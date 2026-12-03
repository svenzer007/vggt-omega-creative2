/**
 * The smaller showcases below the stage. Each is a reasoned application of VGGT-Ω's
 * properties, not a result from the paper, unless `readiness` is 'paper'.
 * Stats quote the paper (arXiv:2605.15195) where marked with a section.
 */

export type Category = 'Manipulation' | 'Navigation' | 'Field robots' | 'Multi-robot' | 'People' | 'Data';
export type Readiness = 'paper' | 'near' | 'adapt' | 'speculative';

export interface Application {
  id: string;
  category: Category;
  title: string;
  hook: string;
  body: string;
  why: string;
  gap: string;
  stat: string;
  statLabel: string;
  /** Where the stat comes from (paper section), or 'illustrative'. */
  statSource: string;
  readiness: Readiness;
  uses: string[];
}

export const READINESS: Record<Readiness, { label: string; note: string }> = {
  paper: { label: 'Shown in the paper', note: 'Measured in simulation (LIBERO)' },
  near: { label: 'Near-term', note: 'Works offline, where speed does not matter' },
  adapt: { label: 'Needs adaptation', note: 'Requires a new head, fine-tuning, or a wrapper' },
  speculative: { label: 'Speculative', note: 'Plausible, with open safety or accuracy questions' },
};

export const CATEGORY_ACCENT: Record<Category, string> = {
  Manipulation: 'coral', Navigation: 'blue', 'Field robots': 'green', 'Multi-robot': 'violet', People: 'amber', Data: 'blue',
};

export const APPLICATIONS: readonly Application[] = [
  {
    id: 'policy',
    category: 'Manipulation',
    title: 'A 3D sense for robot policies',
    hook: 'The paper’s one robotics experiment: VGGT-Ω’s scene tokens, added to a vision-language-action policy, raised success on every LIBERO suite.',
    body: 'OpenVLA-OFT receives its usual image tokens plus VGGT-Ω’s registers. VGGT-Ω stays frozen; only the policy is trained. Because the model estimates the relative pose of every camera itself, the same idea could tolerate a camera that has been bumped or never calibrated.',
    why: 'The registers summarize the whole multi-view scene in a handful of tokens, learned only from reconstruction.',
    gap: 'Shown in simulation only. The model may be too slow to run at every control step, so tokens could be refreshed at a lower rate.',
    stat: '98.5%',
    statLabel: 'LIBERO success, frozen scene tokens',
    statSource: 'Paper Sec. 4.4, Table 3',
    readiness: 'paper',
    uses: ['Scene tokens', 'Camera poses'],
  },
  {
    id: 'calib',
    category: 'Manipulation',
    title: 'Self-calibrating camera rigs',
    hook: 'Hand-eye and multi-camera calibration usually means a checkerboard routine, repeated every time a camera moves.',
    body: 'Show the cameras an ordinary scene and VGGT-Ω estimates every camera’s pose and lens parameters at once. Bundle adjustment then polishes that estimate to the precision calibration needs.',
    why: 'Pose and intrinsics come from one forward pass, and the authors note feed-forward output is a strong starting point for bundle adjustment.',
    gap: 'On its own it is less precise than bundle adjustment in well-conditioned settings, so the refinement step stays.',
    stat: '1 pass',
    statLabel: 'poses and intrinsics together',
    statSource: 'Paper Sec. 6',
    readiness: 'near',
    uses: ['Camera poses', 'Intrinsics'],
  },
  {
    id: 'twin',
    category: 'Manipulation',
    title: 'Real-to-sim digital twins',
    hook: 'Walk around a workcell with a phone and get a scene to train and test robot policies in simulation.',
    body: 'Poses and depth from VGGT-Ω seed a Gaussian-splat or mesh reconstruction, which is then placed in a simulator. Casual handheld video replaces a slow, brittle structure-from-motion step.',
    why: 'Fast, robust poses from unordered frames, up to about 1,250 frames in one pass.',
    gap: 'Real-world scale needs a known object or a measurement, and splat optimization still runs afterward.',
    stat: '~1,250',
    statLabel: 'frames in one pass',
    statSource: 'Paper Sec. 4.2, Fig. 7',
    readiness: 'near',
    uses: ['Camera poses', 'Depth', 'Point maps'],
  },
  {
    id: 'nbv',
    category: 'Manipulation',
    title: 'Choosing the next best view',
    hook: 'Before grasping, look where the reconstruction is least sure.',
    body: 'VGGT-Ω outputs a confidence value for every depth estimate. Regions of low confidence tell the wrist camera where to look next, so the robot gathers views only where they help.',
    why: 'Confidence comes with every prediction at no extra cost.',
    gap: 'Confidence must be calibrated. The authors found the confidence loss unstable when fine-tuning on small datasets.',
    stat: 'Per pixel',
    statLabel: 'confidence for every depth value',
    statSource: 'Paper Sec. 5',
    readiness: 'adapt',
    uses: ['Confidence', 'Depth'],
  },
  {
    id: 'odometry',
    category: 'Navigation',
    title: 'A sturdier visual-odometry front end',
    hook: 'Turning in place and crowded scenes are classic failure cases for feature-based odometry.',
    body: 'Reconstruct short windows of frames and stitch them together, as follow-up work did with the original VGGT. Each window gives poses even when the camera barely translates.',
    why: 'Feed-forward pose estimation handles little or no parallax and scenes full of moving objects.',
    gap: 'Not a streaming model: it needs windowing, alignment between windows, and metric scale from wheels or an IMU.',
    stat: '+77%',
    statLabel: 'camera AUC@3° on Sintel vs prior best',
    statSource: 'Paper Sec. 4.2, Table 1',
    readiness: 'adapt',
    uses: ['Camera poses', 'Dynamic scenes'],
  },
  {
    id: 'reloc',
    category: 'Navigation',
    title: 'Where am I? Relocalizing from scene tokens',
    hook: 'A robot that has lost track of itself needs to recognize the place it is in.',
    body: 'Use the registers as a compact descriptor of each place for loop closure, or feed a new image together with stored map images and read off its pose directly.',
    why: 'Registers aggregate the whole scene, and the paper shows they carry high-level, partly semantic information.',
    gap: 'They were not trained for retrieval; a contrastive fine-tune, like the paper’s language alignment, would be needed.',
    stat: 'Tokens',
    statLabel: 'a compact summary per place',
    statSource: 'Paper Sec. 3.1.2',
    readiness: 'adapt',
    uses: ['Scene tokens'],
  },
  {
    id: 'language',
    category: 'Navigation',
    title: 'Find it by description',
    hook: '“Go to the cluttered kitchen” needs a map that can be searched with words.',
    body: 'After a short fine-tune, VGGT-Ω’s registers matched VLM descriptions of 100 videos with 76.8% top-1 and 97.0% top-3 accuracy. Map segments could be searched the same way.',
    why: 'The registers aligned with language without hurting geometry.',
    gap: 'The alignment describes a whole image sequence, not individual objects.',
    stat: '76.8%',
    statLabel: 'top-1 text retrieval (100 videos)',
    statSource: 'Paper Sec. 4.4',
    readiness: 'adapt',
    uses: ['Scene tokens', 'Language alignment'],
  },
  {
    id: 'agri',
    category: 'Field robots',
    title: 'Plants that won’t hold still',
    hook: 'Leaves move in the wind, which breaks reconstruction methods that assume a rigid scene.',
    body: 'Reconstruction that tolerates motion could support 3D plant measurement and locating fruit for picking.',
    why: 'VGGT-Ω is trained on dynamic content and leads on the dynamic benchmarks in the paper (DyCheck, Sintel, TUM-Dynamic).',
    gap: 'Farm imagery is outside its training data; expect fine-tuning.',
    stat: '3',
    statLabel: 'dynamic benchmarks led',
    statSource: 'Paper Sec. 4.2',
    readiness: 'adapt',
    uses: ['Dynamic scenes', 'Depth'],
  },
  {
    id: 'driving',
    category: 'Field robots',
    title: 'Surround cameras that check themselves',
    hook: 'Six or more cameras on a vehicle drift out of calibration over months of driving.',
    body: 'Run the model on a few synchronised frames to compare each camera’s estimated pose with its calibration, or auto-label driving logs with depth and poses offline.',
    why: 'Joint pose estimation across many cameras, with driving data (Waymo, Virtual KITTI) in the training mix.',
    gap: 'Real-time and safety requirements make in-car use unrealistic today; offline checks are the realistic use.',
    stat: 'Waymo',
    statLabel: 'driving data in training',
    statSource: 'Paper Sec. 3.5.1',
    readiness: 'near',
    uses: ['Camera poses', 'Depth'],
  },
  {
    id: 'fleet',
    category: 'Multi-robot',
    title: 'Merging maps across a fleet',
    hook: 'A drone, a quadruped, and a rover each map part of a site, each in its own coordinate frame.',
    body: 'Feed images from all of them into one pass and every camera lands in one shared frame. Order does not matter, and per-image intrinsics mean mixed hardware is fine. The same works for a pile of unordered phone photos.',
    why: 'VGGT-Ω takes unordered images from different cameras and estimates each camera’s lens.',
    gap: 'The frame limit means subsampling large missions.',
    stat: '~1,250',
    statLabel: 'frames per joint pass',
    statSource: 'Paper Sec. 4.2, Fig. 7',
    readiness: 'near',
    uses: ['Camera poses', 'Intrinsics'],
  },
  {
    id: 'cobot',
    category: 'People',
    title: 'Knowing where people are',
    hook: 'A collaborative arm should slow down when someone steps into its workspace.',
    body: 'Reconstruct the people around the arm in 4D and flag when someone is present; speed limits follow the closest distance.',
    why: 'Dynamic-scene reconstruction, plus a human-presence output the authors tested in preliminary experiments.',
    gap: 'Only as an extra layer on top of certified safety systems: learned models fail in odd ways, and the paper notes it once treated humans as part of the ground.',
    stat: 'Prelim.',
    statLabel: 'human-presence token tested',
    statSource: 'Paper Sec. 4.4',
    readiness: 'speculative',
    uses: ['Dynamic scenes', 'Task tokens'],
  },
  {
    id: 'datasets',
    category: 'Data',
    title: '3D labels for 2D robot datasets',
    hook: 'Most large robot datasets have no camera calibration and no depth.',
    body: 'Run VGGT-Ω offline to add camera poses and depth to every episode, so 3D-aware policies can train on existing 2D data. The same outputs can score generated videos for 3D consistency or replay failed episodes in 3D.',
    why: 'Offline use sidesteps latency, and the authors built their own training data with a pipeline that includes VGGT.',
    gap: 'Each episode still needs a scale reference, and results must be quality-filtered, as the authors did.',
    stat: '40M → 0.8M',
    statLabel: 'videos kept by the paper’s filter',
    statSource: 'Paper Sec. 3.5.2',
    readiness: 'near',
    uses: ['Camera poses', 'Depth', 'Confidence'],
  },
];
