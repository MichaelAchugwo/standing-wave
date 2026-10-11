"""Brief GPU access probe for `colab run`; installs nothing and reads no secrets.

CUDA success is not evidence of browser WebGPU support or phone performance.
The caller must release the runtime (use `colab run` without `--keep`).
"""

import csv
import json
from pathlib import Path
import shutil
import subprocess
import sys


def command(arguments, timeout):
    executable = shutil.which(arguments[0])
    if executable is None:
        return {"status": "unavailable"}
    try:
        result = subprocess.run(
            [executable, *arguments[1:]],
            capture_output=True,
            text=True,
            timeout=timeout,
            check=False,
        )
        return {
            "status": "completed",
            "exit_code": result.returncode,
            "stdout": result.stdout[-12000:],
        }
    except subprocess.TimeoutExpired:
        return {"status": "timeout", "timeout_seconds": timeout}
    except OSError as error:
        return {"status": "error", "error_type": type(error).__name__}


CUDA_PROBE = """
import importlib.util
import json
import sys

if importlib.util.find_spec('torch') is None:
    print(json.dumps({'status': 'unavailable', 'reason': 'torch is not installed'}))
    sys.exit(2)

import torch

if not torch.cuda.is_available():
    print(json.dumps({'status': 'unavailable', 'reason': 'CUDA is not available',
                      'torch_version': torch.__version__}))
    sys.exit(2)

values = torch.tensor([-1.5, 0.25, 2.0, 4.5], dtype=torch.float32, device='cuda')
actual = (values * 0.5 + 0.125).cpu().tolist()
expected = [-0.625, 0.25, 1.125, 2.375]
passed = all(abs(a - e) <= 1e-6 for a, e in zip(actual, expected))
print(json.dumps({
    'status': 'passed' if passed else 'failed',
    'device': str(values.device),
    'device_name': torch.cuda.get_device_name(0),
    'torch_version': torch.__version__,
    'cuda_version': torch.version.cuda,
    'actual': actual,
    'expected': expected,
}))
sys.exit(0 if passed else 1)
"""


def public_result(result):
    return {key: value for key, value in result.items() if key != "stdout"}


def main():
    nvidia = command(
        ["nvidia-smi", "--query-gpu=name,driver_version,memory.total", "--format=csv,noheader,nounits"],
        10,
    )
    cuda = command([sys.executable, "-c", CUDA_PROBE], 35)
    try:
        cuda_result = json.loads(cuda.get("stdout", ""))
    except (ValueError, TypeError):
        cuda_result = {"status": "error", "reason": "no structured CUDA result"}
    devices = []
    if nvidia.get("exit_code") == 0:
        for row in csv.reader(nvidia.get("stdout", "").splitlines()):
            if len(row) == 3:
                devices.append(dict(zip(("name", "driver_version", "memory_total_mib"),
                                        (value.strip() for value in row))))
    vulkan = command(["vulkaninfo", "--summary"], 10)
    vulkan_fields = {"deviceName", "deviceType", "apiVersion", "driverName", "driverVersion", "driverInfo"}
    vulkan_summary = []
    for line in vulkan.get("stdout", "").splitlines():
        key, separator, value = line.strip().partition("=")
        if separator and key.strip() in vulkan_fields:
            vulkan_summary.append({key.strip(): value.strip()})
    passed = (
        nvidia.get("exit_code") == 0
        and bool(devices)
        and cuda.get("exit_code") == 0
        and cuda_result.get("status") == "passed"
    )
    report = {
        "schema_version": 1,
        "gpu_access_passed": passed,
        "nvidia": {**public_result(nvidia), "devices": devices},
        "cuda": {**public_result(cuda), "result": cuda_result},
        "vulkan": {**public_result(vulkan), "device_summary": vulkan_summary},
        "vulkan_icd_files": sorted(
            path.name for path in Path("/usr/share/vulkan/icd.d").glob("*.json")
        ),
        "chrome": {
            name: shutil.which(name)
            for name in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser")
        },
        "webgpu_tested": False,
        "phone_performance_tested": False,
    }
    print(json.dumps(report, indent=2))
    return 0 if passed else 2


if __name__ == "__main__":
    sys.exit(main())
