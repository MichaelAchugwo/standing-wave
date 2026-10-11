# Optional Colab GPU access probe

This developer tool checks a remotely allocated NVIDIA GPU and a tiny Float32
CUDA calculation. It is independent of the game and installs no packages. It
does not establish WebGPU support, solver correctness or phone performance.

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
preference is to try H100 first, then G4:

```sh
cd '/mnt/d/Standing Wave'
~/.local/bin/colab run -s standing-wave-h100-probe --gpu H100 --timeout 90 tools/colab/probe.py
~/.local/bin/colab sessions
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
