"""Provision an isolated graphics toolchain on an explicitly acknowledged Colab VM.

Upload to /content/provision.py, then execute remotely through a CLI wrapper:
python /content/provision.py --colab
Never executes the NVIDIA driver installer or changes the kernel driver.
"""

import argparse
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import shutil
import signal
import subprocess
import tarfile
import time
import urllib.request


PREFIX = Path("/content/standing-wave-toolchain")
DRIVER_VERSION = "580.82.07"
NODE_VERSION = "24.19.0"
NODE_NAME = f"node-v{NODE_VERSION}-linux-x64.tar.xz"
NODE_SHA256 = "14b342e71204f811bde6153be8e04b62aef63c236fef92b55f9c83154b409647"
DRIVER_NAME = f"NVIDIA-Linux-x86_64-{DRIVER_VERSION}-no-compat32.run"
DRIVER_SHA256 = "c8a3c1306a6abb1d9856d966b42dc8ebd0d5f76275a34e59650d9c14e57cc0c4"


def run(args, timeout=120, env=None, cwd=None):
    """Bound the entire child process group; never print arbitrary environment data."""
    proc = subprocess.Popen(
        [str(arg) for arg in args], stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
        text=True, env=env, cwd=cwd, start_new_session=True,
    )
    try:
        output, _ = proc.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        os.killpg(proc.pid, signal.SIGKILL)
        proc.communicate()
        raise RuntimeError(f"{Path(str(args[0])).name} exceeded {timeout}s") from None
    if proc.returncode:
        raise RuntimeError(
            f"{Path(str(args[0])).name} exited {proc.returncode}: {output[-5000:]}"
        )
    return output


def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def download(url, destination, expected=None):
    if destination.exists() and expected and digest(destination) == expected:
        return
    temporary = destination.with_suffix(destination.suffix + ".partial")
    deadline = time.monotonic() + 600
    with urllib.request.urlopen(url, timeout=45) as response, temporary.open("wb") as out:
        while True:
            if time.monotonic() > deadline:
                raise RuntimeError("Download exceeded 600s")
            chunk = response.read(1024 * 1024)
            if not chunk:
                break
            out.write(chunk)
    if expected and digest(temporary) != expected:
        raise RuntimeError(f"Checksum mismatch: {destination.name}")
    temporary.replace(destination)


def apt_install(packages, env):
    command = ["apt-get", "install", "--no-install-recommends", *packages]
    plan = run(["apt-get", "-s", *command[1:]], 120, env)
    forbidden = re.compile(r"^(?:nvidia|libnvidia|cuda|linux-(?:image|headers|modules))", re.I)
    for line in plan.splitlines():
        fields = line.split()
        if fields and fields[0] == "Remv":
            raise RuntimeError("Refusing an apt plan that removes packages")
        if len(fields) > 1 and fields[0] == "Inst" and forbidden.match(fields[1]):
            raise RuntimeError(f"Refusing driver/kernel package change: {fields[1]}")
    run([*command[:2], "-y", *command[2:]], 900, env)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--colab", action="store_true", help="Acknowledge this is a disposable Colab VM")
    args = parser.parse_args(argv)
    if not args.colab:
        raise RuntimeError("Explicit --colab acknowledgment is required")
    if platform.system() != "Linux" or platform.machine() not in ("x86_64", "AMD64"):
        raise RuntimeError("This provisioner requires Linux x86_64")
    if os.geteuid() != 0 or not Path("/content").is_dir():
        raise RuntimeError("This provisioner requires a Colab-style root runtime with /content")
    versions = set(run([
        "nvidia-smi", "--query-gpu=driver_version", "--format=csv,noheader,nounits"
    ], 15).split())
    if versions != {DRIVER_VERSION}:
        raise RuntimeError(f"Expected installed NVIDIA driver {DRIVER_VERSION}; found {sorted(versions)}")

    PREFIX.mkdir(parents=True, exist_ok=True)
    downloads = PREFIX / "downloads"
    downloads.mkdir(exist_ok=True)
    apt_env = dict(os.environ, DEBIAN_FRONTEND="noninteractive", LC_ALL="C")
    print("Installing generic graphics and archive dependencies", flush=True)
    run(["apt-get", "update"], 300, apt_env)
    apt_install(["ca-certificates", "curl", "xz-utils", "binutils", "libvulkan1",
                 "vulkan-tools", "libglvnd0", "libegl1", "xvfb", "xauth"], apt_env)

    print("Installing Google Chrome from Google's HTTPS package", flush=True)
    chrome_deb = downloads / "google-chrome-stable_current_amd64.deb"
    download("https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb", chrome_deb)
    apt_install([str(chrome_deb)], apt_env)

    print("Extracting pinned Node.js", flush=True)
    node_archive = downloads / NODE_NAME
    download(f"https://nodejs.org/dist/v{NODE_VERSION}/{NODE_NAME}", node_archive, NODE_SHA256)
    node_root = PREFIX / f"node-v{NODE_VERSION}-linux-x64"
    with tarfile.open(node_archive, "r:xz") as archive:
        archive.extractall(PREFIX, filter="data")
    node_env = dict(os.environ)
    node_env["PATH"] = str(node_root / "bin") + os.pathsep + node_env.get("PATH", "")
    node_version = run([node_root / "bin/node", "--version"], 15, node_env).strip()
    npm_version = run([node_root / "bin/npm", "--version"], 15, node_env).strip()
    if node_version != f"v{NODE_VERSION}" or npm_version != "11.17.0":
        raise RuntimeError("Pinned Node/npm version verification failed")

    print("Extracting matching NVIDIA graphics userspace only", flush=True)
    driver_archive = downloads / DRIVER_NAME
    download(f"https://download.nvidia.com/XFree86/Linux-x86_64/{DRIVER_VERSION}/{DRIVER_NAME}",
             driver_archive, DRIVER_SHA256)
    extracted = PREFIX / f"nvidia-extracted-{DRIVER_VERSION}"
    if not extracted.exists():
        run(["sh", driver_archive, "--extract-only", "--target", extracted], 180, cwd=PREFIX)
    graphics = PREFIX / f"graphics-{DRIVER_VERSION}"
    graphics.mkdir(exist_ok=True)
    stems = ["libEGL_nvidia", "libGLX_nvidia", "libnvidia-eglcore", "libnvidia-glcore",
             "libnvidia-glsi", "libnvidia-glvkspirv", "libnvidia-gpucomp", "libnvidia-tls",
             "libnvidia-allocator", "libnvidia-cfg"]
    copied = []
    for stem in stems:
        candidates = list(extracted.glob(f"{stem}.so.{DRIVER_VERSION}"))
        if len(candidates) != 1:
            raise RuntimeError(f"Expected one exact-version graphics library: {stem}")
        target = graphics / candidates[0].name
        shutil.copy2(candidates[0], target)
        copied.append(target.name)
        dynamic = run(["readelf", "-d", target], 15)
        match = re.search(r"\(SONAME\).*?\[([^\]]+)\]", dynamic)
        if match and match.group(1) != target.name:
            link = graphics / match.group(1)
            if link.name != match.group(1):
                raise RuntimeError("Unexpected SONAME path")
            if link.is_symlink():
                link.unlink()
            elif link.exists():
                raise RuntimeError("Refusing to replace a non-symlink library alias")
            link.symlink_to(target.name)

    manifests = list(extracted.glob("nvidia_icd.json"))
    if len(manifests) != 1:
        raise RuntimeError("Expected NVIDIA's shipped Vulkan ICD manifest")
    manifest = json.loads(manifests[0].read_text())
    manifest["ICD"]["library_path"] = str(graphics / f"libEGL_nvidia.so.{DRIVER_VERSION}")
    icd = graphics / "nvidia_icd.json"
    icd.write_text(json.dumps(manifest, indent=2) + "\n")
    # Persist only deliberate toolchain overrides, never the inherited environment.
    overrides = {
        "PATH_PREFIX": str(node_root / "bin"),
        "LD_LIBRARY_PATH_PREFIX": str(graphics),
        "VK_DRIVER_FILES": str(icd),
        "VK_ICD_FILENAMES": str(icd),
        "CHROME_PATH": shutil.which("google-chrome") or "/usr/bin/google-chrome-stable",
    }
    (PREFIX / "env.json").write_text(json.dumps(overrides, indent=2) + "\n")
    child_env = dict(node_env)
    child_env["LD_LIBRARY_PATH"] = str(graphics) + (
        os.pathsep + child_env["LD_LIBRARY_PATH"] if child_env.get("LD_LIBRARY_PATH") else ""
    )
    child_env.update({key: overrides[key] for key in ("VK_DRIVER_FILES", "VK_ICD_FILENAMES")})
    vulkan_output = run(["vulkaninfo", "--summary"], 45, child_env)
    allowed = {"deviceName", "deviceType", "apiVersion", "driverName", "driverVersion", "driverInfo"}
    fields = []
    for line in vulkan_output.splitlines():
        key, separator, value = line.strip().partition("=")
        if separator and key.strip() in allowed:
            fields.append({key.strip(): value.strip()})
    if not any("NVIDIA" in item.get("deviceName", "") for item in fields):
        raise RuntimeError("Vulkan did not enumerate an NVIDIA hardware device")
    after = set(run(["nvidia-smi", "--query-gpu=driver_version",
                     "--format=csv,noheader,nounits"], 15).split())
    if after != versions:
        raise RuntimeError("NVIDIA driver version changed unexpectedly")
    report = {
        "driver_version": DRIVER_VERSION,
        "node_version": node_version,
        "npm_version": npm_version,
        "chrome_version": run([overrides["CHROME_PATH"], "--version"], 15).strip(),
        "chrome_deb_sha256": digest(chrome_deb),
        "nvidia_archive_sha256": DRIVER_SHA256,
        "node_archive_sha256": NODE_SHA256,
        "private_graphics_libraries": copied,
        "vulkan_device_fields": fields,
        "environment_file": str(PREFIX / "env.json"),
        "webgpu_tested": False,
    }
    (PREFIX / "provision-report.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report, indent=2), flush=True)


if __name__ == "__main__":
    main()
