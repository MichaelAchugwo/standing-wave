"""Run the implemented verification suites in an already provisioned Colab VM.

This script allocates nothing and never authenticates. The caller owns runtime
cleanup. Upload a Git bundle, provision Node/npm/Chrome/Vulkan, then run:

    python run-tests.py --commit FULL_SHA --node-bin /content/node/bin \
        --browser-profile colab-hardware --colab-no-sandbox

Exit 0 means the implemented checks passed. It does NOT mean release acceptance
passed: the summary separately records an incomplete release and the verifier's
original exit code. Full logs and test evidence are retained in the output archive.
"""

import argparse
from collections import Counter
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import signal
import stat
import subprocess
import sys
import tarfile
import tempfile
import time


def sha256_file(path):
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def write_json(path, value):
    path.write_text(json.dumps(value, indent=2) + "\n", encoding="utf-8")


def positive_timeout(value):
    timeout = int(value)
    if not 1 <= timeout <= 3600:
        raise argparse.ArgumentTypeError("Timeout must be between 1 and 3600 seconds.")
    return timeout


def arguments():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bundle", type=Path, default=Path("/content/standing-wave.bundle"))
    parser.add_argument("--commit", required=True, help="Exact full source commit SHA.")
    parser.add_argument("--output-root", type=Path, default=Path("/content/standing-wave-test-results"))
    parser.add_argument("--node-bin", type=Path, help="Prepend the provisioned Node/npm bin directory.")
    parser.add_argument("--browser-profile", choices=("swiftshader", "colab-hardware", "colab-swiftshader"), default="colab-hardware")
    parser.add_argument("--colab-no-sandbox", action="store_true", help="Explicit isolated Colab Linux root browser opt-out.")
    parser.add_argument("--install-timeout", type=positive_timeout, default=600)
    parser.add_argument("--suite-timeout", type=positive_timeout, default=600)
    args = parser.parse_args()
    if not re.fullmatch(r"[a-fA-F0-9]{40}|[a-fA-F0-9]{64}", args.commit):
        parser.error("--commit must be a full hexadecimal Git object ID.")
    if sys.platform != "linux":
        parser.error("This runner is for a provisioned Linux Colab runtime.")
    if args.colab_no_sandbox and args.browser_profile not in ("colab-hardware", "colab-swiftshader"):
        parser.error("The sandbox opt-out is limited to explicit Colab profiles.")
    if not args.bundle.is_file():
        parser.error("The uploaded Git bundle does not exist.")
    args.commit = args.commit.lower()
    return args


def child_environment(args, run_directory):
    # Only inherit graphics/runtime settings. Do not copy OAuth, proxy tokens,
    # cloud credentials, or the invoking process's entire environment into tests.
    permitted = (
        "PATH", "LANG", "LC_ALL", "LD_LIBRARY_PATH", "VK_ICD_FILENAMES",
        "VK_DRIVER_FILES", "VK_LOADER_DRIVERS_SELECT", "__EGL_VENDOR_LIBRARY_FILENAMES",
        "XDG_RUNTIME_DIR", "DISPLAY", "WAYLAND_DISPLAY",
    )
    environment = {key: os.environ[key] for key in permitted if key in os.environ}
    if args.browser_profile == "colab-hardware":
        environment.pop("DISPLAY", None)
        environment.pop("WAYLAND_DISPLAY", None)
    if args.node_bin:
        environment["PATH"] = str(args.node_bin.resolve()) + os.pathsep + environment.get("PATH", os.defpath)
    home = run_directory / "home"
    home.mkdir()
    for filename in ("npmrc", "global-npmrc"):
        (home / filename).touch()
    environment.update({
        "HOME": str(home), "CI": "1", "NO_COLOR": "1", "TZ": "UTC",
        "GIT_CONFIG_NOSYSTEM": "1", "GIT_CONFIG_GLOBAL": os.devnull,
        "GIT_TERMINAL_PROMPT": "0", "NPM_CONFIG_USERCONFIG": str(home / "npmrc"),
        "NPM_CONFIG_GLOBALCONFIG": str(home / "global-npmrc"),
        "NPM_CONFIG_CACHE": str(run_directory / "npm-cache"),
        "PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD": "1", "SW_BROWSER_PROFILE": args.browser_profile,
    })
    if args.colab_no_sandbox:
        environment["SW_COLAB_NO_SANDBOX"] = "1"
    return environment


def suite_command_prefix(browser_profile, environment):
    """Create X11 authentication inside the filtered subprocess environment."""
    if browser_profile != "colab-hardware":
        return []
    for executable in ("xvfb-run", "xauth"):
        if shutil.which(executable, path=environment.get("PATH", os.defpath)) is None:
            raise RuntimeError("The colab-hardware profile requires " + executable + "; run the Colab provisioner first.")
    return ["xvfb-run", "-a", "-s", "-screen 0 1440x1000x24"]


def stop_process_group(process):
    """Clean up only the session created for this exact subprocess."""
    try:
        os.killpg(process.pid, signal.SIGTERM)
    except ProcessLookupError:
        return
    try:
        process.wait(timeout=5)
    except subprocess.TimeoutExpired:
        pass
    try:
        os.killpg(process.pid, signal.SIGKILL)
    except ProcessLookupError:
        pass
    process.wait()


def run_command(name, command, cwd, environment, timeout, evidence):
    log = evidence / (name + ".log")
    started = time.monotonic()
    result = {"command": command, "timeout_seconds": timeout, "log": log.name}
    print("Running " + name + "...", flush=True)
    with log.open("wb") as output:
        process = subprocess.Popen(command, cwd=cwd, env=environment, stdin=subprocess.DEVNULL,
                                   stdout=output, stderr=subprocess.STDOUT, start_new_session=True)
        try:
            result["exit_code"] = process.wait(timeout=timeout)
            result["status"] = "completed"
        except subprocess.TimeoutExpired:
            result.update({"exit_code": None, "status": "timeout"})
        finally:
            stop_process_group(process)
    result["duration_seconds"] = round(time.monotonic() - started, 3)
    write_json(evidence / (name + ".command.json"), result)
    print(name + ": " + result["status"] + ", exit " + str(result["exit_code"]), flush=True)
    if result["exit_code"] != 0:
        contents = log.read_text(encoding="utf-8", errors="replace")
        print(contents[-24000:], flush=True)
        if len(contents) > 24000:
            print("Earlier output is retained in full in " + str(log), flush=True)
    return result


def require_success(result, label):
    if result.get("status") != "completed" or result.get("exit_code") != 0:
        raise RuntimeError(label + " failed; see its complete command log.")


def copy_owned_evidence(source, destination):
    """Copy only regular files, refusing links rather than following them."""
    if source.is_symlink():
        raise RuntimeError("Refusing a symlink evidence path: " + str(source))
    if not source.exists():
        return
    info = source.lstat()
    if stat.S_ISREG(info.st_mode):
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, destination)
    elif stat.S_ISDIR(info.st_mode):
        destination.mkdir(parents=True, exist_ok=True)
        for child in sorted(source.iterdir()):
            copy_owned_evidence(child, destination / child.name)
    else:
        raise RuntimeError("Refusing a non-regular evidence path: " + str(source))


def classify_report(report, command, scope, commit):
    """Do not turn a verifier failure into a passing or incomplete result."""
    problems = []
    if not isinstance(report, dict):
        return {"status": "failed", "problems": ["Missing structured verification report."]}
    build = report.get("build", {})
    gates = report.get("gates", [])
    if report.get("schemaVersion") != 1 or report.get("scope") != scope:
        problems.append("Unexpected verification schema or scope.")
    if not isinstance(build, dict) or build.get("commit") != commit or build.get("dirty") is not False:
        problems.append("Verification did not use the requested clean commit.")
    if report.get("cleanCheckout") is not True:
        problems.append("Verifier did not confirm a clean checkout.")
    if not isinstance(gates, list) or not gates or any(not isinstance(gate, dict) for gate in gates):
        problems.append("Verification gate evidence is missing or malformed.")
        gates = []
    statuses = Counter(gate.get("status", "invalid") for gate in gates)
    failed_gates = [{"id": gate.get("id"), "status": gate.get("status"), "reason": gate.get("reason")}
                    for gate in gates if gate.get("status") not in ("passed", "not-implemented")]
    required = [gate for gate in gates if gate.get("requiredInScope") is True]
    command_ok = command.get("status") == "completed"
    status = "failed"
    if not problems and command_ok and command.get("exit_code") == 0:
        if report.get("scopePassed") is True and required and all(gate.get("status") == "passed" for gate in required):
            if scope != "release" or (report.get("releasePassed") is True and report.get("releaseStatus") == "passed"):
                status = "passed"
    elif not problems and scope == "release" and command_ok and command.get("exit_code") == 1:
        if (report.get("scopePassed") is False and report.get("releasePassed") is False
                and report.get("releaseStatus") == "incomplete" and statuses["not-implemented"] > 0
                and statuses["passed"] > 0 and not failed_gates):
            status = "incomplete"
    if status == "failed" and not problems:
        problems.append("Verifier exit code, gate outcomes, or acceptance flags do not establish a passing scope or an exclusively unimplemented release remainder.")
    return {"status": status, "verifier_exit_code": command.get("exit_code"), "counts": dict(statuses),
            "failed_gates": failed_gates, "problems": problems,
            "verifier_problems": report.get("problems", []), "release_passed": report.get("releasePassed") is True}


def run_suite(scope, source, environment, args, evidence, command_prefix):
    label = "m0" if scope == "M0" else "release"
    latest_report = source / "artifacts" / "verification.json"
    latest_report.unlink(missing_ok=True)
    prior_runs = set((source / "artifacts" / "verification").glob("*"))
    command = [*command_prefix, "npm", "run", "verify"]
    if scope != "release":
        command += ["--", "--milestone=" + scope]
    result = run_command(label, command, source, environment, args.suite_timeout, evidence)
    snapshot = evidence / label
    snapshot.mkdir()
    for relative in ("artifacts/verification.json", "artifacts/unit.json", "artifacts/playwright.json",
                     "test-results", "docs/shots"):
        copy_owned_evidence(source / relative, snapshot / relative)
    new_runs = set((source / "artifacts" / "verification").glob("*")) - prior_runs
    for directory in sorted(new_runs):
        copy_owned_evidence(directory, snapshot / "artifacts" / "verification" / directory.name)
    try:
        report = json.loads(latest_report.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        report = None
    classified = classify_report(report, result, scope, args.commit)
    write_json(snapshot / "outcome.json", classified)
    return classified


def archive_evidence(evidence, archive):
    entries = []
    for path in sorted(evidence.rglob("*")):
        if path.is_symlink():
            raise RuntimeError("Refusing a symlink in the evidence archive.")
        if path.is_file():
            entries.append({"path": path.relative_to(evidence).as_posix(), "bytes": path.stat().st_size,
                            "sha256": sha256_file(path)})
    write_json(evidence / "manifest.json", {"algorithm": "sha256", "files": entries})
    with tarfile.open(archive, "w:gz") as output:
        for path in sorted(evidence.rglob("*")):
            if path.is_file() and not path.is_symlink():
                output.add(path, arcname="evidence/" + path.relative_to(evidence).as_posix(), recursive=False)


def main():
    args = arguments()
    args.output_root.mkdir(parents=True, exist_ok=True)
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    run_directory = Path(tempfile.mkdtemp(prefix=timestamp + "-", dir=args.output_root.resolve()))
    evidence = run_directory / "evidence"
    evidence.mkdir()
    source = run_directory / "source"
    summary = {"schema_version": 1, "started_at": datetime.now(timezone.utc).isoformat(),
               "requested_commit": args.commit, "browser_profile": args.browser_profile,
               "display_mode": "authenticated-xvfb-1440x1000x24" if args.browser_profile == "colab-hardware" else "profile-default",
               "display_preflight_passed": False,
               "browser_sandbox_disabled": args.colab_no_sandbox, "status": "setup-failed",
               "implemented_checks_passed": False, "complete_release_passed": False,
               "physical_phone_acceptance": "Not established by Colab or phone emulation.",
               "runtime_cleanup": "Caller must stop its exact task-owned Colab runtime."}
    exit_code = 1
    try:
        environment = child_environment(args, run_directory)
        command_prefix = suite_command_prefix(args.browser_profile, environment)
        summary["display_preflight_passed"] = True
        summary["bundle_sha256"] = sha256_file(args.bundle)
        git = ["git", "-c", "core.hooksPath=/dev/null"]
        require_success(run_command("clone", git + ["clone", "--no-checkout", "--", str(args.bundle.resolve()), str(source)],
                                    run_directory, environment, 120, evidence), "Bundle clone")
        require_success(run_command("checkout", git + ["checkout", "--detach", args.commit], source, environment, 60, evidence), "Checkout")
        require_success(run_command("identity", git + ["rev-parse", "HEAD"], source, environment, 20, evidence), "Source identity")
        if (evidence / "identity.log").read_text().strip() != args.commit:
            raise RuntimeError("The checked-out commit differs from the requested source.")
        require_success(run_command("initial-status", git + ["status", "--porcelain"], source, environment, 20, evidence), "Initial status")
        if (evidence / "initial-status.log").read_text().strip():
            raise RuntimeError("The new source checkout is not clean.")
        for name, expression in (("node", r"v24\.19\.\d+"), ("npm", r"11\.17\.\d+")):
            require_success(run_command(name + "-version", [name, "--version"], source, environment, 30, evidence), name + " version")
            version = (evidence / (name + "-version.log")).read_text().strip()
            summary[name + "_version"] = version
            if not re.fullmatch(expression, version):
                raise RuntimeError(name + " version does not match the checked-in toolchain requirement.")
        require_success(run_command("npm-ci", ["npm", "ci", "--no-audit", "--no-fund"], source, environment,
                                    args.install_timeout, evidence), "Locked dependency installation")
        require_success(run_command("playwright-ffmpeg", ["npx", "--no-install", "playwright", "install", "ffmpeg"],
                                    source, environment, args.install_timeout, evidence), "Gameplay capture dependency")
        summary["m0"] = run_suite("M0", source, environment, args, evidence, command_prefix)
        summary["release"] = run_suite("release", source, environment, args, evidence, command_prefix)
        require_success(run_command("final-status", git + ["status", "--porcelain"], source, environment, 20, evidence), "Final status")
        if (evidence / "final-status.log").read_text().strip():
            raise RuntimeError("Source changed during verification; results are not accepted.")
        implemented_passed = summary["m0"]["status"] == "passed" and summary["release"]["status"] in ("passed", "incomplete")
        summary["implemented_checks_passed"] = implemented_passed
        summary["complete_release_passed"] = implemented_passed and summary["release"]["status"] == "passed"
        summary["status"] = "implemented-checks-passed" if implemented_passed else "tests-failed"
        exit_code = 0 if implemented_passed else 1
    except (Exception, KeyboardInterrupt) as error:
        summary["error"] = type(error).__name__ + ": " + str(error)
        print(summary["error"], file=sys.stderr, flush=True)
    finally:
        summary["finished_at"] = datetime.now(timezone.utc).isoformat()
        summary["runner_exit_code"] = exit_code
        write_json(evidence / "summary.json", summary)
        archive = run_directory / "evidence.tar.gz"
        archive_evidence(evidence, archive)
        print(json.dumps({"summary": summary, "run_directory": str(run_directory),
                          "archive_path": str(archive), "archive_sha256": sha256_file(archive)}, indent=2), flush=True)
    return exit_code


if __name__ == "__main__":
    sys.exit(main())
