# Session 2 notebook: fNIRS analysis with MNE-Python

`fnirs_mne_tutorial.ipynb` runs the whole pipeline on the public MNE fNIRS motor
dataset (NIRx, finger tapping, 8 mm short channels): load → quality → OD → TDDR →
short-channel regression → Hb → filter → block average → GLM → export →
activation, connectivity and graph metrics.

## Setup with uv

1. Install uv (once):
   - macOS / Linux: `curl -LsSf https://astral.sh/uv/install.sh | sh`
   - Windows (PowerShell): `powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"`
2. In this folder:
   ```
   uv sync                  # creates .venv with Python 3.12 and the exact locked packages
   uv run jupyter lab       # opens JupyterLab; open fnirs_mne_tutorial.ipynb
   ```
   uv downloads Python 3.12 itself if you don't have it.

In VS Code, open this folder, run `uv sync`, then pick `.venv` as the notebook kernel.

## Interactive plots

Plots show inside the notebook by default. Set `POPOUT = True` in the first code cell, or run
`popout()` in any cell (`inline()` to go back), to open them in separate windows: scroll through the
recording, zoom, scale the traces with +/-, and click a channel to mark it bad.

## Notes

- The first run downloads the MNE fNIRS motor dataset (~30 MB) to `~/mne_data`.
- Steps 19b and 21b (GLM t-values and activation on a 3D brain) download the fsaverage template brain once (several hundred MB on disk) and draw it with PyVista. With `POPOUT = True`, Step 21c opens one 3D brain in its own window that you can rotate, with a slider to switch between maps.
- Figures and processed files are written to `outputs/` next to the notebook.
- To analyse your own Aurora recording, change `DATA_PATH` in section 1
  (`mne.io.read_raw_snirf("your_file.snirf")` or `mne.io.read_raw_nirx(folder)`).
