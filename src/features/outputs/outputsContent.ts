/*
 * Paper-sourced content for the "Understanding the Outputs" page.
 * Source: Wang et al., "VGGT-Ω", CVPR 2026 — Tables 1–2, Sec. 3 (method), supplement A.1 and C.
 */

export const DATASETS = [
  { key: '7scenes', name: '7 Scenes', type: 'static' },
  { key: 'nrgbd', name: 'NRGBD', type: 'static' },
  { key: 'eth3d', name: 'ETH3D', type: 'static' },
  { key: 'dycheck', name: 'DyCheck', type: 'dynamic' },
  { key: 'sintel', name: 'Sintel', type: 'dynamic' },
  { key: 'tum', name: 'TUM-Dynamic', type: 'dynamic' },
] as const;

export type DatasetKey = (typeof DATASETS)[number]['key'];
export const METHODS = ['MonST3R', 'MapAnything', 'MegaSaM', 'VGGT', 'PI3', 'DA3', 'Ours-1B', 'Ours-10B'] as const;
export type Method = (typeof METHODS)[number];

type Pair = readonly [number, number];
type Table = Record<Method, Record<DatasetKey, Pair>>;

/** Table 1 — camera pose: [AUC@3°, AUC@30°], higher is better. */
export const CAMERA_TABLE: Table = {
  MonST3R: { '7scenes': [9.0, 68.3], nrgbd: [13.9, 79.7], eth3d: [1.7, 14.3], dycheck: [11.5, 45.4], sintel: [4.3, 45.8], tum: [7.7, 48.5] },
  MapAnything: { '7scenes': [5.8, 61.4], nrgbd: [35.2, 88.9], eth3d: [13.2, 51.0], dycheck: [6.1, 60.3], sintel: [2.9, 31.6], tum: [4.3, 40.2] },
  MegaSaM: { '7scenes': [10.6, 71.8], nrgbd: [17.2, 83.1], eth3d: [5.9, 38.1], dycheck: [26.8, 53.1], sintel: [22.5, 58.3], tum: [15.4, 59.0] },
  VGGT: { '7scenes': [10.9, 74.4], nrgbd: [81.7, 97.7], eth3d: [18.8, 62.1], dycheck: [21.0, 78.7], sintel: [15.0, 50.0], tum: [16.6, 61.2] },
  PI3: { '7scenes': [13.3, 77.0], nrgbd: [83.8, 98.2], eth3d: [35.3, 79.6], dycheck: [23.3, 81.0], sintel: [14.8, 53.5], tum: [16.1, 59.2] },
  DA3: { '7scenes': [18.7, 78.2], nrgbd: [86.4, 98.4], eth3d: [46.1, 87.0], dycheck: [32.1, 83.9], sintel: [16.2, 52.7], tum: [20.8, 62.7] },
  'Ours-1B': { '7scenes': [29.6, 83.1], nrgbd: [89.7, 98.8], eth3d: [49.8, 88.5], dycheck: [38.4, 87.3], sintel: [35.3, 73.0], tum: [30.2, 82.3] },
  'Ours-10B': { '7scenes': [36.4, 88.2], nrgbd: [92.5, 99.1], eth3d: [56.3, 90.4], dycheck: [43.7, 90.9], sintel: [40.0, 79.1], tum: [36.4, 87.5] },
};

/** Table 2 — depth: [δ<1.25 (%), AbsRel]. δ higher is better, AbsRel lower is better. */
export const DEPTH_TABLE: Table = {
  MonST3R: { '7scenes': [92.4, 0.075], nrgbd: [98.4, 0.030], eth3d: [95.8, 0.056], dycheck: [93.3, 0.068], sintel: [71.9, 0.263], tum: [85.0, 0.148] },
  MapAnything: { '7scenes': [92.9, 0.070], nrgbd: [98.7, 0.022], eth3d: [96.3, 0.035], dycheck: [97.0, 0.049], sintel: [72.5, 0.251], tum: [93.1, 0.052] },
  MegaSaM: { '7scenes': [93.8, 0.065], nrgbd: [96.2, 0.057], eth3d: [94.8, 0.083], dycheck: [97.4, 0.042], sintel: [74.1, 0.207], tum: [92.9, 0.083] },
  VGGT: { '7scenes': [91.9, 0.073], nrgbd: [99.1, 0.019], eth3d: [97.4, 0.036], dycheck: [95.2, 0.055], sintel: [79.2, 0.189], tum: [92.2, 0.064] },
  PI3: { '7scenes': [92.8, 0.068], nrgbd: [99.2, 0.011], eth3d: [99.6, 0.016], dycheck: [97.4, 0.041], sintel: [82.5, 0.144], tum: [95.5, 0.046] },
  DA3: { '7scenes': [93.0, 0.063], nrgbd: [99.5, 0.010], eth3d: [99.6, 0.015], dycheck: [97.7, 0.039], sintel: [86.1, 0.118], tum: [94.3, 0.049] },
  'Ours-1B': { '7scenes': [94.6, 0.058], nrgbd: [99.6, 0.010], eth3d: [99.8, 0.012], dycheck: [98.4, 0.038], sintel: [89.5, 0.097], tum: [97.4, 0.041] },
  'Ours-10B': { '7scenes': [96.3, 0.050], nrgbd: [99.7, 0.007], eth3d: [99.8, 0.009], dycheck: [98.7, 0.030], sintel: [93.5, 0.081], tum: [98.3, 0.035] },
};

export interface Limitation { title: string; paper: string; robot: string; source: string }

export const LIMITATIONS: readonly Limitation[] = [
  { title: 'Strong motion blur', paper: 'Performance drops significantly in the presence of strong motion blur.', robot: 'Fast-moving robots, or low light with long exposure, can blur frames. Use a faster shutter or drop blurred keyframes.', source: 'Supplement C' },
  { title: 'Abrupt field-of-view changes and distortion', paper: 'Quality degrades with abrupt FoV changes (e.g. 10° to 160° within a few seconds) or highly distorted cameras.', robot: 'Fisheye or zooming cameras need undistortion and a stable FoV.', source: 'Supplement C' },
  { title: 'Relative, not metric, scale', paper: 'Ground-truth depth and translation are normalized by the mean distance of 3D points to the origin during training.', robot: 'A robot needs meters to plan, so fuse with IMU, odometry, stereo, or a known size.', source: 'Supplement A.1' },
  { title: 'Bundle adjustment is still more precise', paper: 'In well-conditioned settings BA remains more precise; feed-forward output can initialize it.', robot: 'Use VGGT-Ω as a fast front end, then refine with BA or a SLAM back end when accuracy matters.', source: 'Discussion' },
  { title: 'Hard scene content', paper: 'Office scenes with many monitors were unstable (linked to noisy training data); masked faces or trademarks may cause artifacts; a person in black clothing can get less smooth depth.', robot: 'Screens, reflective surfaces, and dark textureless objects are common indoors; check confidence there.', source: 'Supplement C' },
  { title: 'Inherited label noise', paper: 'Thin structures such as fence bars can be washed out; BA-derived labels can have a “doming” effect with low reprojection error but wrong global shape.', robot: 'Thin obstacles (cables, railings) may be missed, so don’t rely on depth alone for safety.', source: 'Supplement B' },
];
