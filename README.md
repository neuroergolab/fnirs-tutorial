# fNIRS hands-on tutorial

**From montage to brain networks.** Two 2-hour sessions: recording fNIRS with NIRx NIRSport2 + Aurora, then analysing it in Homer3 and MNE-Python.

Aakash (@nimrobotics) · slides co-worked with Claude

## Get it

```
git clone https://github.com/nimRobotics/fnirs-tutorial.git
cd fnirs-tutorial
```

Keep the folder layout as it is: the slides, notebook and MATLAB scripts find their files relative to their own folders.

```
index.html          landing page (links to everything below)
slides/             session1.html, session2.html, homer3_sim.html (+ engine/, data/, assets/)
notebook/           fnirs_mne_tutorial.ipynb + uv project (pyproject.toml, uv.lock)
matlab/             homer3_tutorial.m, homer3_connectivity.m
data/               sample recording as SNIRF, for Homer3
```

## Slides

Open the website, or `index.html` locally, in Chrome, Edge, Brave or Firefox. Everything works offline.

- `slides/session1.html`: acquisition (montage design, cap fitting, Aurora signal optimisation, quality checks, live finger-tapping recording)
- `slides/session2.html`: analysis (loading, quality and noise, haemoglobin, response metrics, connectivity)

Keys: ← → move · F full screen · S speaker notes · ? all keys

## Notebook

`notebook/fnirs_mne_tutorial.ipynb` runs the Session 2 pipeline end to end in MNE-Python on the public MNE fNIRS motor dataset. Set it up with [uv](https://docs.astral.sh/uv/):

```
cd notebook
uv sync
uv run jupyter lab
```

See [`notebook/README.md`](notebook/README.md) for installing uv and using your own Aurora recording.

## Homer3 (MATLAB) and sample data

The MNE fNIRS motor dataset has only NIRx files, which Homer3 can't read. [`data/MNE-fNIRS-motor-data/Participant-1/NIRS-2019-11-02_002.snirf`](data/MNE-fNIRS-motor-data/Participant-1/) is the same recording as a SNIRF file (11 MB, passes the SNIRF v1.1 validator). The notebook downloads the NIRx version separately, so this folder holds only the SNIRF.

With [Homer3](https://github.com/BUNPC/Homer3) on the MATLAB path (run its `setpaths.m` once), from the repo root:

```matlab
run matlab/homer3_tutorial.m       % scripted Session 2 pipeline on the sample SNIRF -> matlab/outputs/
run matlab/homer3_connectivity.m   % connectivity + graph metrics (needs the Brain Connectivity Toolbox)

cd data/MNE-fNIRS-motor-data/Participant-1
Homer3                             % or explore the recording in the Homer3 GUI
```

The scripts find the data relative to their own folder, so they work from any MATLAB current folder.

See [`data/MNE-fNIRS-motor-data/README.md`](data/MNE-fNIRS-motor-data/README.md).
