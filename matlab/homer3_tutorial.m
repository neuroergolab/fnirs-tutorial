%% fNIRS analysis with Homer3: scripted version of the Session 2 pipeline
% Mirrors fnirs_mne_tutorial.ipynb step for step, so attendees can compare the two tools.
%
% Requirements
%   * MATLAB R2017b or newer (Signal Processing Toolbox recommended)
%   * Homer3: https://github.com/BUNPC/Homer3  (run setpaths.m once from the Homer3 folder)
%   * Data: the sample file data/MNE-fNIRS-motor-data/Participant-1/NIRS-2019-11-02_002.snirf in this repo
%     (default; the same recording the Python notebook uses, so results can be compared directly), OR the SNIRF file
%     Aurora exported in Session 1
%
% Function signatures and default values were checked against the Homer3 master branch
% (FuncRegistry/UserFunctions). Type `help hmrR_<name>` to see them for your installed version.
%
% Sources: Huppert et al. 2009, Appl. Opt. 48(10):D280 (HomER); Homer3 docs and Example pipelines
% (github.com/BUNPC/Homer3); Delpy et al. 1988, Phys. Med. Biol. 33:1433 (MBLL);
% Scholkmann et al. 2010, Physiol. Meas. 31:649 (spline); Molavi & Dumont 2012,
% Physiol. Meas. 33:259 (wavelet).

clear; close all; clc;

%% 0. Paths
homer3_dir = '';            % e.g. 'C:\toolboxes\Homer3', leave empty if already on the path
here = fileparts(mfilename('fullpath'));   % paths are relative to this script, not the current folder
if ~isempty(homer3_dir), cd(homer3_dir); setpaths; cd(here); end

% Sample recording: <repo>/data/... in the cloned repo (one folder up from matlab/)
snirf_file = fullfile(here, '..', 'data', 'MNE-fNIRS-motor-data', 'Participant-1', 'NIRS-2019-11-02_002.snirf');
if ~exist(snirf_file, 'file')   % authoring layout: tutorial/session2/matlab -> tutorial/data
    snirf_file = fullfile(here, '..', '..', 'data', 'MNE-fNIRS-motor-data', 'Participant-1', 'NIRS-2019-11-02_002.snirf');
end
% snirf_file = 'C:\data\2026-12-10_001\2026-12-10_001.snirf';   % <- your Aurora recording
if ~exist(snirf_file, 'file'), error('SNIRF file not found: %s', snirf_file); end
out_dir = fullfile(here, 'outputs'); if ~exist(out_dir, 'dir'), mkdir(out_dir); end

%% 1. Load the data
acq       = SnirfClass(snirf_file);
intensity = acq.data.copy;          % copy: don't modify the acquired object
probe     = acq.probe;
stim      = acq.stim;

fprintf('Loaded %s\n', snirf_file);
tRaw = intensity.GetTime();
fprintf('Sampling rate: %.2f Hz | measurements: %d | duration: %.1f min\n', ...
    1/mean(diff(tRaw)), size(intensity.GetDataTimeSeries(), 2), tRaw(end)/60);
for k = 1:numel(stim)
    fprintf('  condition %-15s : %d trials\n', stim(k).GetName(), size(stim(k).GetData(), 1));
end

%% 2. Look at the data: source-detector distances (short vs long channels)
ml     = intensity.GetMeasList();                  % [src det 0 wavelength]
srcPos = probe.GetSrcPos(); detPos = probe.GetDetPos();
rho    = sqrt(sum((srcPos(ml(:,1),:) - detPos(ml(:,2),:)).^2, 2));   % mm (Homer3 works in mm)
figure('Name', 'Channel distances'); histogram(rho, 30);
xline(10, '--', 'short-channel cut-off'); xlabel('source-detector distance (mm)'); ylabel('# measurements');

% Tip: the Homer3 GUI (type `Homer3` in the data folder) shows the probe and raw traces interactively.

%% 3. Intensity -> optical density
dod = hmrR_Intensity2OD(intensity);

%% 4. Quality check: prune channels
%   dRange   : allowed mean intensity range (raw units). NIRSport2 data are in volts, so the
%              default [1e4 1e7] would prune EVERYTHING. Set dRange to your device's range.
%   SNRthresh: mean/std of intensity (similar idea to Aurora's C.V.: SNR 2 = C.V. 50 %)
%   SDrange  : allowed source-detector distance (mm). [0 45] keeps short channels.
dRange    = [1e-4 10];   % volts, adjust to your data
SNRthresh = 5;           % stricter than the default (2)
SDrange   = [0 45];
mlActAuto = hmrR_PruneChannels(intensity, probe, [], [], dRange, SNRthresh, SDrange);
fprintf('Pruned %d of %d measurements\n', sum(mlActAuto{1}(:,3) == 0), size(mlActAuto{1}, 1));

%% 5a. Motion artifacts: detect, then correct
tMotion = 0.5; tMask = 1.0; STDEVthresh = 50; AMPthresh = 5;      % Homer3 defaults
[tIncAuto, tIncAutoCh] = hmrR_MotionArtifactByChannel(dod, probe, [], mlActAuto, [], ...
                                                      tMotion, tMask, STDEVthresh, AMPthresh);
% Option A: spline interpolation (Scholkmann 2010), good for baseline shifts
dod_spline = hmrR_MotionCorrectSpline(dod, mlActAuto, tIncAutoCh, 0.99, 1);
% Option B: wavelet (Molavi & Dumont 2012), good for spikes. Slow; iqr 1.5 is the default
dod_mc = hmrR_MotionCorrectWavelet(dod_spline, [], mlActAuto, 1.5, 1);
% (Spline followed by wavelet is the combination recommended by Di Lorenzo et al. 2019, NeuroImage 200:511)

figure('Name', 'Motion correction');
d0 = dod.GetDataTimeSeries(); d1 = dod_mc.GetDataTimeSeries(); t = dod.GetTime();
plot(t, d0(:,1), 'Color', [.6 .6 .6]); hold on; plot(t, d1(:,1), 'r');
legend('OD before', 'after spline + wavelet'); xlabel('time (s)'); xlim([0 600]);

%% 5b. Band-pass filter (on OD)
dod_f = hmrR_BandpassFilt(dod_mc, 0.01, 0.5);   % hpf, lpf in Hz

%% 6. OD -> concentration (modified Beer-Lambert law)
% ppf = [1 1] is the Homer3 default: units are then Molar*mm. ppf = [6 6] gives Molar,
% comparable with MNE's ppf=6. Choose one convention for the whole study and report it.
ppf = [6 6];
dc  = hmrR_OD2Conc(dod_f, probe, ppf);

%% 7. Block average
trange = [-5 15];
[dcAvg, dcAvgStd, nTrials] = hmrR_BlockAvg(dc, stim, trange);
yAvg = dcAvg.GetDataTimeSeries('reshape');           % time x Hb(1=HbO,2=HbR,3=HbT) x channel x condition
tAvg = dcAvg.GetTime();
figure('Name', 'Block averages (mean of long channels)');
mlC = dc.GetMeasList(); chRho = rho(ml(:,4) == 1);    % one distance per channel
longCh = chRho > 15;
for c = 1:size(yAvg, 4)
    subplot(1, size(yAvg,4), c); hold on
    plot(tAvg, mean(squeeze(yAvg(:,1,longCh,c)), 2)*1e6, 'r', 'LineWidth', 1.5);
    plot(tAvg, mean(squeeze(yAvg(:,2,longCh,c)), 2)*1e6, 'b', 'LineWidth', 1.5);
    xline(0); title(stim(c).GetName(), 'Interpreter', 'none'); xlabel('time (s)');
end
subplot(1, size(yAvg,4), 1); ylabel('\Delta Hb (\muM)'); legend('HbO', 'HbR');

%% 8. GLM with short-separation regression (hmrR_GLM)
% Homer3's GLM estimates the HRF per condition; with idxBasis = 2 (modified gamma)
% it fits a canonical shape and the HRF amplitude is the beta.
glmSolveMethod      = 2;               % 1 = OLS, 2 = AR-IRLS (Barker et al. 2013), recommended
idxBasis            = 2;               % modified gamma function
paramsBasis         = [0.1 3.0 1.8 3.0];
rhoSD_ssThresh      = 15;              % mm: channels shorter than this are short-separation regressors
flagNuisanceRMethod = 1;               % 1 = regress the short channel with highest correlation
driftOrder          = 0;               % Homer3 docs: use 0 with AR-IRLS (drift is absorbed by the AR model)
dc_unf = hmrR_OD2Conc(dod_mc, probe, ppf);   % GLM models drift itself, so use unfiltered data
[glmAvg, glmAvgStd, nTr, dcNew, dcResid, dcSum2, beta, R, hmrstats] = hmrR_GLM( ...
    dc_unf, stim, probe, mlActAuto, [], tIncAuto, [], trange, glmSolveMethod, idxBasis, ...
    paramsBasis, rhoSD_ssThresh, flagNuisanceRMethod, driftOrder, []);

%% 9. Export processed data
% Processed SNIRF (Homer3 also saves everything in the 'derivatives/homer' folder when you use the GUI)
out = SnirfClass(snirf_file); out.data = dc;          % same metadata/stim, concentration data
out.Save(fullfile(out_dir, 'sub-01_haemo_homer3.snirf'));
% Block averages as CSV: one row per time x channel x Hb x condition
[T, H, C, K] = ndgrid(1:numel(tAvg), 1:size(yAvg,2), 1:size(yAvg,3), 1:size(yAvg,4));
hbNames = {'HbO','HbR','HbT'}; condNames = arrayfun(@(s) string(s.GetName()), stim);
tbl = table(tAvg(T(:)), string(hbNames(H(:)))', C(:), condNames(K(:)), yAvg(:), ...
    'VariableNames', {'time','chroma','channel','condition','value'});
writetable(tbl, fullfile(out_dir, 'sub-01_block_average_homer3.csv'));

%% 10a. Activation metrics: mean amplitude, peak, latency, AUC (3-10 s window)
win = tAvg >= 3 & tAvg <= 10;
rows = {};
for k = 1:size(yAvg,4)
    for hb = 1:2
        for ch = find(longCh)'
            y = squeeze(yAvg(win, hb, ch, k));
            [~, ip] = max(abs(y)); tw = tAvg(win);
            rows(end+1, :) = {condNames(k), hbNames{hb}, ch, mean(y)*1e6, y(ip)*1e6, tw(ip), ...
                              trapz(tw, y)*1e6}; %#ok<SAGROW>
        end
    end
end
act = cell2table(rows, 'VariableNames', {'condition','chroma','channel','mean_uM','peak_uM', ...
                                         'peak_latency_s','auc_uM_s'});
writetable(act, fullfile(out_dir, 'sub-01_activation_metrics_homer3.csv'));
% GLM statistics (t- and p-values per beta) are in hmrstats.tval / hmrstats.pval

%% 10b-c. Connectivity and graph theory
% See homer3_connectivity.m (uses the GLM residuals from this script: dcResid)
save(fullfile(out_dir, 'homer3_results.mat'), 'dc', 'dcResid', 'hmrstats', 'rho', 'ml', 'longCh', 'stim');
fprintf('Done. Outputs in %s\n', out_dir);
