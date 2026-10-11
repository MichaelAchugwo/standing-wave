"""Render diagnostic evidence from an actual CPU report; requires matplotlib."""
import argparse
import json
from pathlib import Path
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

parser = argparse.ArgumentParser()
parser.add_argument("report", type=Path)
parser.add_argument("--out", type=Path, default=Path("artifacts/physics/plots"))
args = parser.parse_args()
report = json.loads(args.report.read_text(encoding="utf-8"))
data = {m["id"]: m["details"] for m in report["measurements"]}
args.out.mkdir(parents=True, exist_ok=True)
fig, axes = plt.subplots(2, 2, figsize=(12, 8), layout="constrained")
slit = data["P2"]
axes[0, 0].plot([p["degrees"] for p in slit["curve"]], [p["power"] for p in slit["curve"]])
for peak in slit["peaks"]:
    axes[0, 0].axvline(peak["expectedDegrees"], color="gray", linestyle="--")
axes[0, 0].set(title="P2 measured slit intensity; dashed: predictions", xlabel="Angle (degrees)", ylabel="Pressure Fourier power")
pipe = data["P3"]
axes[0, 1].semilogy([p["frequency"] for p in pipe["curve"]], [p["ratio"] for p in pipe["curve"]], "o-")
axes[0, 1].axvline(pipe["braggFrequency"], color="gray", linestyle="--")
axes[0, 1].set(title="P3 aperture transmission / independent empty field", xlabel="Frequency (Hz)", ylabel="Power ratio")
series = data["P5"]["series"]
initial = series[0]["invariant"]
axes[1, 0].plot([p["step"] for p in series], [(p["invariant"] / initial - 1) * 1e6 for p in series])
axes[1, 0].set(title="P5 invariant drift", xlabel="Acoustic step", ylabel="Relative change (ppm)")
for run in report["integration"]["cavity"]["runs"]:
    trace = run["trace"]
    axes[1, 1].plot([i / 840 for i in range(0, len(trace), 8)], trace[::8], label=f'{run["driveFrequency"]:.3f} Hz')
axes[1, 1].axvline(8, color="gray", linestyle="--")
axes[1, 1].set(title="Driven cavity and free ring-down", xlabel="Simulation time (s)", ylabel="Fundamental pressure")
axes[1, 1].legend()
fig.suptitle(f'Actual CPU evidence: {report["commit"][:12]}')
fig.savefig(args.out / "physics.png", dpi=160)
fig.savefig(args.out / "physics.pdf")
print(args.out / "physics.png")
