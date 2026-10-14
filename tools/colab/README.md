# Colab GPU verification runbook

These optional developer tools provide an access probe, graphics provisioning
and complete currently implemented test execution. Start with the short probe
below, or use [Complete implemented suites on Colab](#complete-implemented-suites-on-colab).
The [testing record](../../docs/COLAB_TESTING.md) explains results and limitations.
For the separate full-size GPU workload, use [Bare-solver performance preflight](#bare-solver-performance-preflight). Its [dated results](../../docs/PERFORMANCE_RESULTS.md) are not release acceptance.
The access probe itself installs nothing and tests a tiny CUDA calculation;
browser WebGPU needs the separate provision-and-test workflow.

The official [Google Colab CLI](https://github.com/googlecolab/google-colab-cli)
supports Linux/macOS and Python 3.12 or newer. On the Windows development host,
version 0.7.4 is installed in the existing Ubuntu-24.04 WSL distribution:

```powershell
wsl -d Ubuntu-24.04 -- /home/michael/.local/bin/colab version
```

In a WSL terminal, sign in interactively with the subscribed Google account:

```sh
~/.local/bin/colab --auth oauth2 sessions
~/.local/bin/colab usage
```

Follow the printed Google authorization URL and enter its code only in that
terminal. CLI authentication and session files stay in the Linux user's home,
outside this repository. Do not copy their contents into Git or test reports.

From the repository in WSL, run one brief job at a time. The user's standing
preference is to try H100 first:

```sh
cd '/mnt/d/Standing Wave'
~/.local/bin/colab run -s standing-wave-h100-probe --gpu H100 --timeout 90 tools/colab/probe.py
~/.local/bin/colab sessions
~/.local/bin/colab usage
```

Only if that attempt fails, verify that its exact session is gone before
trying G4:

```sh
~/.local/bin/colab run -s standing-wave-g4-probe --gpu G4 --timeout 90 tools/colab/probe.py
~/.local/bin/colab sessions
~/.local/bin/colab usage
```

Use a unique session name if a name is already in use. These commands consume
the account's compute units. GPU availability and entitlement are determined
by Colab at allocation time; naming an accelerator is not proof it was assigned.
Trust the returned GPU identity and actual calculation. Exit 0 means identity
and CUDA arithmetic passed; exit 2 means the probe could not verify both.
Missing Torch or `vulkaninfo` does not prove the GPU or Vulkan is unsupported.

`colab run` attempts to release its runtime afterward; do not add `--keep`.
Verify that each test assignment disappeared from `colab sessions`, even if the
CLI says it terminated. If cleanup fails, stop only the exact test session:

```sh
~/.local/bin/colab stop -s standing-wave-g4-probe
```

An actual hardware WebGPU test must additionally launch Chrome, identify its
adapter, reject software/fallback adapters, dispatch WGSL and check readback
and validation errors. Consult the [Chrome Colab guide](https://developer.chrome.com/docs/web-platform/webgpu/colab-headless),
but inspect the runtime's current driver before making graphics-library
changes: the guide's older pinned driver package is not a universal install command.

## Complete implemented suites on Colab

`provision.py` prepares Node 24.19.0/npm 11.17.0, Chrome and NVIDIA Vulkan
userspace. It currently requires the existing NVIDIA driver **580.82.07** and
extracts matching libraries into `/content/standing-wave-toolchain`; it does
not install an NVIDIA kernel driver. A different installed driver requires a
reviewed provisioning update. The approach follows the official
[Chrome Colab guide](https://developer.chrome.com/docs/web-platform/webgpu/colab-headless),
[Chromium server GPU guidance](https://github.com/chromium/chromium/blob/main/docs/gpu/server-side-headless-linux-chrome-with-gpus.md),
and NVIDIA's documented
[`--extract-only` option](https://download.nvidia.com/XFree86/Linux-x86_64/580.82.07/README/installdriver.html).

`run-tests.py` clones the requested committed source from an uploaded Git bundle
into a fresh directory, runs `npm ci`, then executes both M0 and full-release
verification. For `colab-hardware`, both verifier commands run through
`xvfb-run -a -s '-screen 0 1440x1000x24'`; Chrome remains headless. The runner
requires `xvfb-run` and `xauth` and creates the display/authentication after
filtering the child environment, without inheriting an Xauthority credential.
Software profiles retain their existing launch behavior. It preserves full logs,
reports, screenshots and failure traces
in a checksummed archive. Runner exit 0 means the implemented checks passed;
the separate `complete_release_passed` field must be true for release acceptance.
Unimplemented release gates retain their status and original verifier exit 1.
Colab browser tests cannot establish physical Android/iPhone acceptance.

Use a clean, reviewed commit. Keep authentication in the CLI's standard home
directory; never add credentials or session files to the bundle. Prepare these
two local wrapper files under ignored `artifacts/colab/`. `colab exec -f` does
not forward command-line arguments. Capturing and printing subprocess output
is necessary for the CLI to collect it reliably.

`artifacts/colab/provision-cell.py`:

```python
import subprocess
import sys

result = subprocess.run(
    [sys.executable, "/content/standing-wave-provision.py", "--colab"],
    capture_output=True, text=True, timeout=3000,
)
print(result.stdout, end="")
print(result.stderr, end="", file=sys.stderr)
if result.returncode:
    raise RuntimeError(f"Provisioning exited {result.returncode}")
```

`artifacts/colab/test-cell.py`:

```python
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

# A failed rerun must not leave an earlier result eligible for download.
for filename in ("standing-wave-evidence.tar.gz", "standing-wave-evidence.sha256"):
    (Path("/content") / filename).unlink(missing_ok=True)
config = json.loads(Path("/content/standing-wave-toolchain/env.json").read_text())
env = dict(os.environ)
env["PATH"] = config["PATH_PREFIX"] + os.pathsep + env.get("PATH", "")
env["LD_LIBRARY_PATH"] = config["LD_LIBRARY_PATH_PREFIX"] + (
    os.pathsep + env["LD_LIBRARY_PATH"] if env.get("LD_LIBRARY_PATH") else ""
)
for key in ("VK_DRIVER_FILES", "VK_ICD_FILENAMES"):
    env[key] = config[key]
output_root = Path(tempfile.mkdtemp(prefix="standing-wave-suite-", dir="/content"))
result = subprocess.run(
    [sys.executable, "/content/standing-wave-run-tests.py",
     "--commit", os.environ["SW_TEST_COMMIT"],
     "--output-root", str(output_root),
     "--browser-profile", "colab-hardware", "--colab-no-sandbox"],
    env=env, capture_output=True, text=True, timeout=2400,
)
print(result.stdout, end="")
print(result.stderr, end="", file=sys.stderr)
archives = list(output_root.glob("*/evidence.tar.gz"))
if len(archives) != 1:
    raise RuntimeError("Expected exactly one evidence archive; inspect the run output")
# Retain failure evidence too; download this copy before releasing the runtime.
shutil.copyfile(archives[0], "/content/standing-wave-evidence.tar.gz")
digest = hashlib.sha256()
with archives[0].open("rb") as stream:
    for chunk in iter(lambda: stream.read(1024 * 1024), b""):
        digest.update(chunk)
Path("/content/standing-wave-evidence.sha256").write_text(digest.hexdigest() + "\n")
print("Download: /content/standing-wave-evidence.tar.gz")
print("Archive SHA256: " + digest.hexdigest())
if result.returncode:
    raise RuntimeError(f"Verification runner exited {result.returncode}; evidence retained")
```

The explicit sandbox opt-out is only for this isolated Colab root runtime
testing local project content. Do not carry it into normal desktop browsing.
For a separate software run, change the wrapper's profile to
`colab-swiftshader`; retain its results separately and make no hardware claim.
The hardware profile waits once for Chrome's CDP `SystemInfo.getInfo` before
creating a test page, verifies an NVIDIA renderer and zero GPU process crashes,
and checks the renderer/crash count again after each test. Its `gpu-startup`
attachments preserve both snapshots. This feature-information barrier performs no application
GPU warm-up, sleeps or retries; it does not by itself establish reliable cold startup.
An authenticated Xvfb display passed 30 independent fresh-home/browser launches
on the allocated diagnostic runtime: five WebGPU and five WebGL2 probes in each
of the baseline-CDP, blank-frame and headed variants. Earlier displayless launches
were intermittent. This supports the display requirement for this environment;
it is not a universal driver/browser guarantee or a completed suite result.
The subsequent clean suite run at `77d97bc370fd82739ce0737b01f5670e5bf73565`
passed all 72 unit tests and all 8 browser tests in each verification invocation.
M0 passed; the full-release ledger remained incomplete for 21 future gates.
Exact environment, archive hashes and cleanup are recorded in [PROGRESS](../../docs/PROGRESS.md).

Run the following in WSL from the repository after saving the wrappers. It
tries **H100 first**, records existing sessions, downloads evidence before
cleanup, and stops only its uniquely named test session. If H100 allocation or
the hardware suite fails, retain the failure evidence, verify cleanup, then
repeat with `sw_gpu=G4`. Do not allocate G4 while the H100 attempt is still active.

```sh
(
    set -eu
    cd '/mnt/d/Standing Wave'
    test -z "$(git status --porcelain)"
    mkdir -p artifacts/colab
    sw_commit=$(git rev-parse HEAD)
    git bundle create artifacts/colab/standing-wave.bundle HEAD
    sw_gpu=H100
    sw_session="standing-wave-tests-$(python3 -c 'import uuid; print(uuid.uuid4().hex)')"
    ~/.local/bin/colab sessions
    ~/.local/bin/colab usage
    cleanup() {
        sw_exit=$?
        trap - EXIT
        if ! ~/.local/bin/colab stop -s "$sw_session"; then
            printf 'Cleanup needs attention for %s\n' "$sw_session" >&2
            sw_exit=1
        fi
        if ! ~/.local/bin/colab sessions; then
            sw_exit=1
        fi
        exit "$sw_exit"
    }
    trap cleanup EXIT
    trap 'exit 130' INT
    trap 'exit 143' TERM
    ~/.local/bin/colab new -s "$sw_session" --gpu "$sw_gpu"
    ~/.local/bin/colab upload -s "$sw_session" artifacts/colab/standing-wave.bundle /content/standing-wave.bundle
    ~/.local/bin/colab upload -s "$sw_session" tools/colab/provision.py /content/standing-wave-provision.py
    ~/.local/bin/colab upload -s "$sw_session" tools/colab/run-tests.py /content/standing-wave-run-tests.py
    ~/.local/bin/colab exec -s "$sw_session" -f artifacts/colab/provision-cell.py --timeout 3060
    ~/.local/bin/colab download -s "$sw_session" /content/standing-wave-toolchain/provision-report.json "artifacts/colab/$sw_session-provision.json"
    test -s "artifacts/colab/$sw_session-provision.json"
    ~/.local/bin/colab exec -s "$sw_session" -f artifacts/colab/test-cell.py --env "SW_TEST_COMMIT=$sw_commit" --timeout 2460 || true
    sw_archive="artifacts/colab/$sw_session-evidence.tar.gz"
    ~/.local/bin/colab download -s "$sw_session" /content/standing-wave-evidence.tar.gz "$sw_archive"
    ~/.local/bin/colab download -s "$sw_session" /content/standing-wave-evidence.sha256 "$sw_archive.sha256"
    python3 - "$sw_archive" "$sw_archive.sha256" "$sw_commit" <<'PY'
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import sys
import tarfile

def sha256(stream):
    digest = hashlib.sha256()
    for chunk in iter(lambda: stream.read(1024 * 1024), b""):
        digest.update(chunk)
    return digest.hexdigest()

expected_hash = Path(sys.argv[2]).read_text().strip()
with open(sys.argv[1], "rb") as stream:
    actual_hash = sha256(stream)
if not re.fullmatch(r"[a-f0-9]{64}", expected_hash) or actual_hash != expected_hash:
    raise RuntimeError("Downloaded archive SHA256 mismatch")
with tarfile.open(sys.argv[1], "r:gz") as archive:
    members = archive.getmembers()
    by_name = {member.name: member for member in members}
    if len(by_name) != len(members) or any(not member.isfile() for member in members):
        raise RuntimeError("Archive must contain unique regular files only")
    def read_json(name):
        member = by_name[name]
        if member.size > 1_000_000:
            raise RuntimeError("Expected a small JSON metadata file")
        with archive.extractfile(member) as stream:
            return json.load(stream)
    manifest = read_json("evidence/manifest.json")
    if manifest.get("algorithm") != "sha256":
        raise RuntimeError("Unexpected manifest algorithm")
    expected_names = {"evidence/manifest.json"}
    for entry in manifest["files"]:
        relative = PurePosixPath(entry["path"])
        name = "evidence/" + entry["path"]
        if relative.is_absolute() or ".." in relative.parts or name in expected_names:
            raise RuntimeError("Invalid or duplicate manifest path")
        expected_names.add(name)
        member = by_name[name]
        with archive.extractfile(member) as stream:
            if member.size != entry["bytes"] or sha256(stream) != entry["sha256"]:
                raise RuntimeError("Evidence integrity mismatch: " + name)
    if set(by_name) != expected_names:
        raise RuntimeError("Archive and manifest file inventories differ")
    summary = read_json("evidence/summary.json")
print(json.dumps({
    "archive_sha256": actual_hash,
    "manifest_files_verified": len(manifest["files"]),
    "m0": summary.get("m0", {}).get("status", "missing"),
    "release": summary.get("release", {}).get("status", "missing"),
    "implemented_checks_passed": summary.get("implemented_checks_passed"),
    "complete_release_passed": summary.get("complete_release_passed"),
    "runner_exit_code": summary.get("runner_exit_code"),
}, indent=2))
passed = (summary.get("requested_commit") == sys.argv[3]
          and summary.get("implemented_checks_passed") is True
          and type(summary.get("runner_exit_code")) is int
          and summary.get("runner_exit_code") == 0)
sys.exit(0 if passed else 1)
PY
)
```

CLI 0.7.4 was observed returning shell exit 0 even when remote Python raised
`RuntimeError`. The local archive check above therefore determines success from
the runner's structured result. Before reading the summary, it verifies the
downloaded archive SHA-256 and every manifest file's size/hash, rejecting missing,
extra or duplicate files. It never extracts the archive. A release status of
`incomplete` remains incomplete even when all implemented checks pass.
A missing provisioning report or evidence archive fails
the workflow and still triggers cleanup.

Inspect `evidence/summary.json` and the browser capability attachments for actual
outcomes and adapter identities; CLI completion alone is not a test pass.
The verified archive SHA-256 should also match the runner's printed
`archive_sha256`. Verify the final session listing no longer contains the
exact test session. If release fails or the CLI is interrupted, repeat
`colab stop -s EXACT_TEST_SESSION` and check again. Leave all pre-existing
sessions untouched.

## Bare-solver performance preflight

`run-preflight.py` uses the provisioned toolchain and helper functions from
`run-tests.py`, but runs the separate benchmark instead of the release verifier.
It clones an uploaded bundle at an exact clean commit, runs `npm ci` and
`bench:build`, then executes all four quick cases followed by all four standard
cases (three 10 s + 60 s trials each). Expect approximately 15 minutes after
provisioning. The standard subprocess has a 1,200-second limit.

Use the H100-first allocation, provisioning and owned-session cleanup procedure
above. If H100 fails, retain the failure and confirm cleanup before trying G4.
Do not reuse or stop a runtime belonging to other work. With `sw_session` set to
the exact runtime allocated by that procedure, run these commands from WSL in
the repository:

```sh
test -z "$(git status --porcelain)"
sw_commit=$(git rev-parse HEAD)
git bundle create artifacts/colab/standing-wave-perf.bundle HEAD
~/.local/bin/colab upload -s "$sw_session" artifacts/colab/standing-wave-perf.bundle /content/standing-wave-perf.bundle
~/.local/bin/colab upload -s "$sw_session" tools/colab/run-tests.py /content/standing-wave-run-tests.py
~/.local/bin/colab upload -s "$sw_session" tools/colab/run-preflight.py /content/standing-wave-run-preflight.py
```

Save this wrapper as ignored `artifacts/colab/perf-cell.py`:

```python
import os
import subprocess
import sys

result = subprocess.run([
    sys.executable, "/content/standing-wave-run-preflight.py",
    "--commit", os.environ["SW_TEST_COMMIT"],
], timeout=3000, check=False, capture_output=True, text=True)
print(result.stdout, end="")
print(result.stderr, end="", file=sys.stderr)
if result.returncode:
    raise RuntimeError(f"Preflight runner exited {result.returncode}; inspect retained evidence")
```

Execute and download the completed archive before cleanup:

```sh
~/.local/bin/colab exec -s "$sw_session" -f artifacts/colab/perf-cell.py --env "SW_TEST_COMMIT=$sw_commit" --timeout 3060 || true
sw_archive="artifacts/colab/$sw_session-perf-evidence.tar.gz"
~/.local/bin/colab download -s "$sw_session" /content/standing-wave-perf-evidence.tar.gz "$sw_archive"
~/.local/bin/colab download -s "$sw_session" /content/standing-wave-perf-evidence.sha256 "$sw_archive.sha256"
```

The outer limits allow the cumulative setup/command bounds and archive cleanup;
they are not a planned measurement duration. Missing helper/toolchain files or
early environment/display setup failures can occur before the archive guard and
leave no archive. Preserve the provisioning report and CLI error in that case.
The guarded execution command keeps evidence retrieval reachable under `set -e`;
it does not turn the run into a pass. If execution reports an error, still attempt
evidence download; a CLI exit code does not determine success. Confirm the
summary's start/finish timestamps belong to this attempt, especially if manually
repeating a run in an existing runtime. Use the archive/manifest integrity check in the
previous section with these paths and `sw_commit`. Replace its suite-specific
`passed` predicate with the following preflight predicate, keeping all archive
digest, member, manifest size/hash, duplicate-path and inventory checks:

```python
passed = (summary.get("requested_commit") == sys.argv[3]
          and summary.get("status") == "measured"
          and summary.get("source_clean_after") is True
          and summary.get("quick", {}).get("status") == "measured"
          and summary.get("standard", {}).get("status") == "measured"
          and type(summary.get("runner_exit_code")) is int
          and summary.get("runner_exit_code") == 0)
```

Read `standard.json`, `standard-outcome.json` and `summary.json`. A measured
status requires all API/component cases, CPU comparisons, finite/nonzero final
states, identified NVIDIA hardware, clean source and empty browser error audits.
It does **not** require `bareBudgetMet` to be true: preserve slow results as valid
measurements. Inspect all twelve trial flags and timings separately. The runner
copies its executed source into evidence, records helper/bundle hashes, and
records before/after GPU snapshots without changing clocks or power settings.

After downloading and verifying evidence, stop only `sw_session` and check the
fresh session inventory. The Python runner does not allocate or stop runtimes.
Keep the enclosing cleanup trap active on all failure paths. Do not run another
kernel status command while the long benchmark cell owns the kernel; it may
queue behind the workload and time out without indicating a benchmark failure.

The first recorded G4 run used an archived wrapper with identical execution and
classification logic but a G4-specific display label and cleanup message. The
maintained wrapper generalizes those descriptions for future NVIDIA allocations
and resolves a supplied bundle path before changing working directories;
actual adapter metadata, not the label, establishes the device. See the
[performance record](../../docs/PERFORMANCE_RESULTS.md) for the exact tested source
and evidence hash.

The October 14 browser suite records a short silent gameplay video. `run-tests.py` now explicitly installs Playwright’s FFmpeg dependency after `npm ci` in the disposable runtime. This runner update has passed Python syntax checking but has not been exercised on a new Colab allocation; no new remote GPU result is implied.
