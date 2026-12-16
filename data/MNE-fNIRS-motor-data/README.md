# MNE fNIRS motor dataset (participant 1)

This is the recording used throughout Session 2. It comes from the MNE fNIRS motor dataset (Luke et al.; `mne.datasets.fnirs_motor`, OSF dj3eh). It was recorded on a NIRx NIRScout at 7.8 Hz: 56 channels at 760 and 850 nm, including 8 mm short channels, with finger tapping (left or right hand) and a control condition, 30 blocks each, 5 s long.

The original download has only the native NIRx files (`.wl1`, `.wl2`, `.hdr`, …). MNE reads those, but **Homer3 can't**. So this repo ships `Participant-1/NIRS-2019-11-02_002.snirf` on its own (the NIRx files are downloaded by the notebook into `~/mne_data`): it is the same raw intensity, converted with MNE-NIRS `write_raw_snirf`, and it passes the SNIRF v1.1 validator (pysnirf2). The conditions are named `Control`, `Tapping/Left` and `Tapping/Right`.

The notebook (Step 20) also writes this same file next to the downloaded NIRx files, if it is missing there.

## Open it in the Homer3 GUI

```matlab
cd data/MNE-fNIRS-motor-data/Participant-1   % from the repo root
Homer3          % loads every .snirf in the current folder
```

Homer3 writes its results into `derivatives/homer` in that folder. Delete that folder to start over.

## Use it from a script

```matlab
acq = SnirfClass('NIRS-2019-11-02_002.snirf');
```

`matlab/homer3_tutorial.m` (in this repo) uses this file by default; it finds it relative to its own folder, so it works from any MATLAB current folder.
