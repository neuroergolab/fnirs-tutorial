%% Functional connectivity and graph theory (MATLAB): Session 2, part 3
% Run homer3_tutorial.m first: it saves the GLM residuals (task-regressed "background" signal).
%
% Requirements: Brain Connectivity Toolbox (BCT), https://sites.google.com/site/bctnet/
%               (add its folder to the MATLAB path)
%
% Sources: Rubinov & Sporns 2010, NeuroImage 52:1059 (BCT and graph measures);
%          Santosa et al. 2017, J. Biomed. Opt. 22(5):055002 (pre-whitening for fNIRS connectivity);
%          Garrison et al. 2015, NeuroImage 118:651 (threshold choice affects reliability).

clear; close all;
out_dir = fullfile(fileparts(mfilename('fullpath')), 'outputs');   % written by homer3_tutorial.m
load(fullfile(out_dir, 'homer3_results.mat'));   % dc, dcResid, rho, ml, longCh

%% 1. Pick long-channel HbO residuals
Y   = dcResid.GetDataTimeSeries('reshape');        % time x Hb x channel
X   = squeeze(Y(:, 1, longCh));                     % HbO, long channels only
X   = X(:, all(isfinite(X)));                       % drop pruned (NaN) channels
fs  = 1 / mean(diff(dcResid.GetTime()));
nCh = size(X, 2);

%% 2. Connectivity: naive vs pre-whitened Pearson correlation
R_naive = corr(X);

p = round(2 * fs);                                  % AR order, ~2 s of history
E = zeros(size(X,1) - p, nCh);
for c = 1:nCh
    x = X(:, c);
    L = zeros(numel(x) - p, p);
    for k = 1:p, L(:, k) = x(p-k+1:end-k); end
    E(:, c) = x(p+1:end) - L * (L \ x(p+1:end));     % AR innovations
end
R = corr(E);
Z = atanh(min(max(R, -0.999999), 0.999999)); Z(1:nCh+1:end) = 0;   % Fisher z

figure('Name', 'Connectivity');
subplot(1,2,1); imagesc(R_naive, [-1 1]); axis square; colorbar; title('naive r');
subplot(1,2,2); imagesc(R, [-1 1]);       axis square; colorbar; title('pre-whitened r');
colormap(redblue_cmap());

%% 3. Graph metrics across a range of densities (BCT)
densities = 0.10:0.05:0.40;
M = zeros(numel(densities), 6);
for i = 1:numel(densities)
    W = threshold_proportional(Z, densities(i));    % keep strongest X % of weights
    A = double(W > 0);                              % binarise
    D = distance_bin(A);
    [lambda, eff] = charpath(D, 0, 0);              % char. path length, global efficiency
    [~, Q] = modularity_und(A);
    M(i, :) = [densities(i), mean(degrees_und(A)), mean(strengths_und(W)), ...
               mean(clustering_coef_bu(A)), eff, Q];
end
T = array2table(M, 'VariableNames', {'density','mean_degree','mean_strength', ...
                                     'clustering','global_efficiency','modularity_Q'});
disp(T); writetable(T, fullfile(out_dir, 'graph_metrics_by_density_homer3.csv'));

figure('Name', 'Graph metrics vs density');
plot(T.density, [T.clustering T.global_efficiency T.modularity_Q], '-o');
legend('clustering', 'global efficiency', 'modularity Q'); xlabel('edge density');

%% 4. Nodal metrics at 20 % density (hubs)
A20  = double(threshold_proportional(Z, 0.20) > 0);
node = table((1:nCh)', degrees_und(A20)', clustering_coef_bu(A20), betweenness_bin(A20)', ...
             'VariableNames', {'channel','degree','clustering','betweenness'});
writetable(node, fullfile(out_dir, 'nodal_metrics_density20_homer3.csv'));

function c = redblue_cmap(n)
    if nargin < 1, n = 256; end
    h = n/2; r = [linspace(0,1,h) ones(1,h)]'; b = [ones(1,h) linspace(1,0,h)]';
    g = [linspace(0,1,h) linspace(1,0,h)]'; c = [r g b];
end
