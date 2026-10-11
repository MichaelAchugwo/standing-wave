"""Measure one provisioned Colab GPU; no allocation, login, clock changes or release acceptance."""
import argparse
from datetime import datetime, timezone
import importlib.util
import json
import os
from pathlib import Path
import re
import shutil
import sys
import tempfile
from types import SimpleNamespace

HELPER = Path('/content/standing-wave-run-tests.py')
spec = importlib.util.spec_from_file_location('standing_wave_runner_helpers', HELPER)
helpers = importlib.util.module_from_spec(spec)
spec.loader.exec_module(helpers)


def classify(path, command, commit, standard):
    if not path.is_file():
        return {'status': 'failed', 'problems': ['Missing benchmark report.']}
    report = json.loads(path.read_text())
    problems = []
    runner = report.get('runner', {})
    provenance = report.get('buildInfo', {}).get('source', {})
    if command.get('status') != 'completed' or command.get('exit_code') != 0:
        problems.append('Benchmark process did not complete successfully.')
    if report.get('schemaVersion') != 2 or report.get('kind') != 'bare-solver-feasibility-only':
        problems.append('Unexpected benchmark report identity.')
    if runner.get('commit') != commit or runner.get('dirty') is not False:
        problems.append('Runner did not attest the requested clean source commit.')
    if provenance.get('commit') != commit or provenance.get('dirty') is not False:
        problems.append('Build does not attest the requested clean source commit.')
    if runner.get('hardwareVerified') is not True:
        problems.append('Hardware verification was not established.')
    if report.get('canceled') is not False or report.get('hiddenDuringRun') is not False:
        problems.append('Run was canceled, hidden, or lacks visibility evidence.')
    if report.get('standardDuration') is not standard or report.get('runs') != (3 if standard else 1):
        problems.append('Unexpected measurement schedule.')
    if report.get('configuration', {}).get('width') != 704 or report.get('configuration', {}).get('height') != 576 or report.get('substepsPerFrame') != 14:
        problems.append('Unexpected full-grid workload.')
    audit = runner.get('audit')
    if not isinstance(audit, dict) or not audit or any(not isinstance(value, list) or value for value in audit.values()):
        problems.append('Browser audit is missing or contains errors.')
    cases = report.get('cases', [])
    expected = {('webgpu', 1), ('webgpu', 3), ('webgl2', 1), ('webgl2', 3)}
    if len(cases) != 4 or {(entry.get('backend'), entry.get('components')) for entry in cases} != expected:
        problems.append('Expected one result for each API/component combination.')
    concise = []
    for entry in cases:
        trials = entry.get('trials', [])
        if entry.get('status') != 'measured' or entry.get('validation', {}).get('passed') is not True:
            problems.append('A workload did not pass numerical validation and measurement.')
        if len(trials) != (3 if standard else 1):
            problems.append('A workload has the wrong number of trials.')
        for trial in trials:
            metadata = trial.get('metadata', {})
            if entry.get('backend') == 'webgpu':
                adapter = metadata.get('adapter', {})
                hardware = adapter.get('isFallbackAdapter') is False and 'nvidia' in json.dumps(adapter).lower()
            else:
                hardware = metadata.get('software') is False and 'nvidia' in str(metadata.get('renderer', '')).lower()
            if trial.get('status') != 'measured' or not hardware:
                problems.append('A trial failed or lacks a verified hardware adapter.')
            if trial.get('finalState', {}).get('finite') is not True or not trial.get('finalState', {}).get('peak', 0) > 0:
                problems.append('A full-grid trial lacks finite, nonzero final state evidence.')
        concise.append({
            'backend': entry.get('backend'), 'components': entry.get('components'), 'status': entry.get('status'),
            'validation_passed': entry.get('validation', {}).get('passed'),
            'trials': [{key: trial.get(key) for key in ('run', 'status', 'completedFramesPerSecond', 'completionMs', 'gpuMs', 'gpuTimingSamples', 'bareBudgetMet')} for trial in trials],
        })
    return {'status': 'measured' if not problems else 'failed', 'problems': sorted(set(problems)), 'cases': concise,
            'target_device_acceptance': False, 'release_acceptance': False}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--commit', required=True)
    parser.add_argument('--bundle', type=Path, default=Path('/content/standing-wave-perf.bundle'))
    args = parser.parse_args()
    args.bundle = args.bundle.resolve()
    if sys.platform != 'linux' or not re.fullmatch(r'[a-f0-9]{40}|[a-f0-9]{64}', args.commit) or not args.bundle.is_file():
        parser.error('Requires Linux, an exact lowercase full commit SHA, and uploaded bundle.')
    for filename in ('standing-wave-perf-evidence.tar.gz', 'standing-wave-perf-evidence.sha256'):
        (Path('/content') / filename).unlink(missing_ok=True)
    toolchain = json.loads(Path('/content/standing-wave-toolchain/env.json').read_text())
    os.environ['LD_LIBRARY_PATH'] = toolchain['LD_LIBRARY_PATH_PREFIX'] + (os.pathsep + os.environ['LD_LIBRARY_PATH'] if os.environ.get('LD_LIBRARY_PATH') else '')
    for key in ('VK_ICD_FILENAMES', 'VK_DRIVER_FILES'):
        os.environ[key] = toolchain[key]
    root = Path('/content/standing-wave-perf-results')
    root.mkdir(exist_ok=True)
    run = Path(tempfile.mkdtemp(prefix=datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ-'), dir=root))
    evidence = run / 'evidence'
    evidence.mkdir()
    source = run / 'source'
    run_args = SimpleNamespace(browser_profile='colab-hardware', colab_no_sandbox=True, node_bin=Path(toolchain['PATH_PREFIX']))
    environment = helpers.child_environment(run_args, run)
    summary = {'schema_version': 1, 'kind': 'bare-solver-feasibility-only', 'requested_commit': args.commit,
               'started_at': datetime.now(timezone.utc).isoformat(), 'status': 'setup-failed',
               'bundle_sha256': helpers.sha256_file(args.bundle), 'runner_sha256': helpers.sha256_file(Path(__file__)),
               'helpers_sha256': helpers.sha256_file(HELPER), 'display_mode': 'authenticated-xvfb-1440x1000x24',
               'complete_release_passed': False, 'target_device_acceptance': False,
               'runtime_cleanup': 'Caller must download and verify evidence, then stop only the runtime allocated for this test.'}
    helpers.write_json(evidence / 'live-status.json', {'stage': 'setup', 'run_directory': str(run)})
    Path('/content/standing-wave-perf-active-run.txt').write_text(str(run) + '\n')
    prefix = helpers.suite_command_prefix('colab-hardware', environment)
    git = ['git', '-c', 'core.hooksPath=/dev/null']
    exit_code = 1
    def command(name, argv, timeout=120, cwd=None, required=True):
        helpers.write_json(evidence / 'live-status.json', {'stage': name, 'updated_at': datetime.now(timezone.utc).isoformat(), 'run_directory': str(run)})
        result = helpers.run_command(name, argv, cwd or source, environment, timeout, evidence)
        if required:
            helpers.require_success(result, name)
        return result
    def gpu_snapshot(label):
        result = command(label, ['nvidia-smi', '--query-gpu=name,driver_version,memory.total,pstate,temperature.gpu,clocks.current.graphics,clocks.current.sm,clocks.current.memory,utilization.gpu,power.draw,power.limit', '--format=csv,noheader,nounits'], 30, required=False)
        if result['exit_code'] != 0:
            command(label + '-identity', ['nvidia-smi', '--query-gpu=name,driver_version,memory.total', '--format=csv,noheader,nounits'], 30, required=False)
    try:
        helpers.copy_owned_evidence(Path('/content/standing-wave-toolchain/provision-report.json'), evidence / 'provision-report.json')
        helpers.copy_owned_evidence(Path(__file__), evidence / 'perf-runner.py')
        command('clone', git + ['clone', '--no-checkout', '--', str(args.bundle), str(source)], cwd=run)
        command('checkout', git + ['checkout', '--detach', args.commit], 60)
        command('identity', git + ['rev-parse', 'HEAD'], 20)
        if (evidence / 'identity.log').read_text().strip() != args.commit:
            raise RuntimeError('Exact source checkout identity mismatch.')
        command('initial-status', git + ['status', '--porcelain'], 20)
        if (evidence / 'initial-status.log').read_text().strip():
            raise RuntimeError('Initial source checkout is not clean.')
        command('node-version', ['node', '--version'], 20)
        command('npm-version', ['npm', '--version'], 20)
        if (evidence / 'node-version.log').read_text().strip() != 'v24.19.0' or (evidence / 'npm-version.log').read_text().strip() != '11.17.0':
            raise RuntimeError('Unexpected provisioned Node/npm version.')
        command('npm-ci', ['npm', 'ci', '--no-audit', '--no-fund'], 600)
        command('bench-build', ['npm', 'run', 'bench:build'], 120)
        helpers.copy_owned_evidence(source / 'artifacts/perf-preflight/dist/build-info.json', evidence / 'build-info.json')
        gpu_snapshot('gpu-before')
        quick = command('quick', [*prefix, 'node', 'tools/perf-preflight/run.mjs', '--quick', '--label=Colab NVIDIA GPU; actual adapter recorded per trial', '--out=' + str(evidence / 'quick.json')], 180, required=False)
        summary['quick'] = classify(evidence / 'quick.json', quick, args.commit, False)
        helpers.write_json(evidence / 'quick-outcome.json', summary['quick'])
        gpu_snapshot('gpu-after-quick')
        if summary['quick']['status'] != 'measured':
            summary['status'] = 'quick-failed'
            raise RuntimeError('Quick diagnostic failed; standard measurement not started.')
        standard = command('standard', [*prefix, 'node', 'tools/perf-preflight/run.mjs', '--label=Colab NVIDIA GPU; actual adapter recorded per trial', '--out=' + str(evidence / 'standard.json')], 1200, required=False)
        summary['standard'] = classify(evidence / 'standard.json', standard, args.commit, True)
        helpers.write_json(evidence / 'standard-outcome.json', summary['standard'])
        summary['status'] = 'measured' if summary['standard']['status'] == 'measured' else 'standard-failed'
        exit_code = 0 if summary['status'] == 'measured' else 1
    except (Exception, KeyboardInterrupt) as error:
        summary['error'] = type(error).__name__ + ': ' + str(error)
        print(summary['error'], file=sys.stderr, flush=True)
    finally:
        if source.is_dir():
            try:
                gpu_snapshot('gpu-after')
                status = command('final-status', git + ['status', '--porcelain'], 20, required=False)
                summary['source_clean_after'] = status['exit_code'] == 0 and not (evidence / 'final-status.log').read_text().strip()
                if not summary['source_clean_after']:
                    summary['status'] = 'source-dirty-or-unverified'
                    exit_code = 1
            except Exception as error:
                summary['final_check_error'] = type(error).__name__ + ': ' + str(error)
                exit_code = 1
        summary['finished_at'] = datetime.now(timezone.utc).isoformat()
        summary['runner_exit_code'] = exit_code
        helpers.write_json(evidence / 'summary.json', summary)
        helpers.write_json(evidence / 'live-status.json', {'stage': 'finished', 'run_directory': str(run), 'runner_exit_code': exit_code})
        archive = run / 'evidence.tar.gz'
        helpers.archive_evidence(evidence, archive)
        digest = helpers.sha256_file(archive)
        # Fresh process/run directory prevents accepting a prior run's artifacts.
        shutil.copyfile(archive, '/content/standing-wave-perf-evidence.tar.gz')
        Path('/content/standing-wave-perf-evidence.sha256').write_text(digest + '\n')
        print(json.dumps({'summary': summary, 'run_directory': str(run), 'archive_path': str(archive), 'archive_sha256': digest}, indent=2), flush=True)
    return exit_code


if __name__ == '__main__':
    sys.exit(main())
