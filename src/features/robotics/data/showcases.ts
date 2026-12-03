/**
 * The four large showcases at the top of the Robotics page. Each one is a scripted,
 * simulated scene: the step times here drive both the narration and the 3D animation.
 */

export type ShowcaseId = 'grasp' | 'human' | 'crowd' | 'drone';
/** Which reconstruction a scene shows: the script's choice, the baseline, or VGGT-Ω. */
export type ViewMode = 'story' | 'baseline' | 'vggt';
export type Vec3 = [number, number, number];

export interface Shot {
  position: Vec3;
  target: Vec3;
}

export interface ShowcaseStep {
  at: number;
  title: string;
  body: string;
  /** What the scene shows in story mode during this step. */
  view: 'baseline' | 'vggt';
  shot: Shot;
}

export interface Showcase {
  id: ShowcaseId;
  short: string;
  category: string;
  title: string;
  hook: string;
  robot: string;
  duration: number;
  baselineLabel: string;
  /** Index of the step where VGGT-Ω's output first exists (it needs captured frames). */
  outputStep: number;
  supplies: string[];
  missing: string;
  steps: ShowcaseStep[];
}

export const SHOWCASES: readonly Showcase[] = [
  {
    id: 'grasp',
    short: 'Invisible objects',
    category: 'Manipulation · grasping',
    title: 'Grasping what depth cameras miss',
    hook: 'Glass and polished metal defeat active depth sensors. RGB frames from a wrist camera, passed through VGGT-Ω, could fill the holes.',
    robot: 'Franka Emika Panda · Intel RealSense D435i',
    duration: 30,
    baselineLabel: 'Depth camera',
    outputStep: 2,
    supplies: ['Depth from RGB alone', 'Camera poses', 'Per-pixel confidence'],
    missing: 'Real-world scale (taken here from the arm’s own motion) and a test on a real robot.',
    steps: [
      {
        at: 0,
        title: 'A depth camera looks at the table',
        body: 'The mug comes back clean. The glass returns almost nothing, and the polished can is patchy: light passes through or glances off instead of returning.',
        view: 'baseline',
        shot: { position: [1.75, 0.95, 1.3], target: [0.5, 0.22, -0.05] },
      },
      {
        at: 5.5,
        title: 'The wrist camera sweeps a short arc',
        body: 'The arm moves its camera through a few viewpoints. Only the color frames are kept: no depth, no calibration board.',
        view: 'baseline',
        shot: { position: [1.3, 1.12, 1.2], target: [0.42, 0.28, 0] },
      },
      {
        at: 13,
        title: 'One forward pass of VGGT-Ω',
        body: 'From those frames the model predicts every camera’s pose and a depth map per frame. The glass appears, with lower confidence at its edges.',
        view: 'vggt',
        shot: { position: [1.22, 0.66, 0.92], target: [0.56, 0.08, 0] },
      },
      {
        at: 18.5,
        title: 'Scale comes from the arm itself',
        body: 'VGGT-Ω’s geometry has no units. The joint encoders know exactly how far the camera moved between two frames, which converts it to meters.',
        view: 'vggt',
        shot: { position: [0.95, 0.95, 1.05], target: [0.33, 0.42, 0] },
      },
      {
        at: 22.5,
        title: 'Grasp the glass',
        body: 'With a surface to aim at, the gripper closes on the glass instead of on empty space.',
        view: 'vggt',
        shot: { position: [1.08, 0.55, 0.82], target: [0.52, 0.15, 0] },
      },
    ],
  },
  {
    id: 'human',
    short: 'Learning from video',
    category: 'Manipulation · imitation',
    title: 'Learning a task from a human video',
    hook: 'Videos of people doing tasks are everywhere, but hands and objects move, which breaks classical reconstruction. VGGT-Ω is trained on dynamic scenes.',
    robot: 'Franka Emika Panda',
    duration: 32,
    baselineLabel: 'Rigid SfM',
    outputStep: 2,
    supplies: ['Dynamic-scene reconstruction', 'Camera path from handheld video', 'Motion-aware features'],
    missing: 'VGGT-Ω dropped the original VGGT’s point-tracking head, so a separate tracker and hand-pose model are needed.',
    steps: [
      {
        at: 0,
        title: 'A person demonstrates the task',
        body: 'Someone moves a cup onto a coaster while filming with a handheld phone. The phone, the hand, and the cup are all moving.',
        view: 'vggt',
        shot: { position: [-1.05, 0.9, 0.95], target: [0.55, 0.16, 0.3] },
      },
      {
        at: 8,
        title: 'Rigid reconstruction smears the motion',
        body: 'Classical structure from motion assumes nothing moves. The hand and cup become smeared ghosts and the camera track breaks.',
        view: 'baseline',
        shot: { position: [-0.75, 0.9, 1.15], target: [0.22, 0.1, 0] },
      },
      {
        at: 13,
        title: 'VGGT-Ω recovers cameras and 4D geometry',
        body: 'One pass gives the phone’s path and per-frame depth. The counter stays still while the moving hand and cup are reconstructed frame by frame.',
        view: 'vggt',
        shot: { position: [-0.5, 0.95, 1.1], target: [0.32, 0.1, 0.1] },
      },
      {
        at: 20,
        title: 'Extract the object’s path',
        body: 'The cup’s 3D trajectory, with the moments of grasp and release, is what the robot needs to copy.',
        view: 'vggt',
        shot: { position: [0.25, 1.25, 0.95], target: [0.22, 0.12, 0] },
      },
      {
        at: 24,
        title: 'The robot replays the task',
        body: 'The trajectory is retargeted to the arm. The hand itself is not copied: a separate hand-pose model would handle finer grasps.',
        view: 'vggt',
        shot: { position: [0.95, 0.9, 1.35], target: [0.2, 0.18, -0.15] },
      },
    ],
  },
  {
    id: 'crowd',
    short: 'Crowded spaces',
    category: 'Navigation · mapping',
    title: 'Crossing a crowded concourse',
    hook: 'A map built from camera frames should hold walls and pillars, not every person who walked past.',
    robot: 'Boston Dynamics Spot',
    duration: 32,
    baselineLabel: 'Rigid map',
    outputStep: 0,
    supplies: ['Robust in dynamic scenes', 'Turning with little parallax', 'Motion-aware features'],
    missing: 'VGGT-Ω is not a streaming model: frame windows must be stitched together, with real-world scale from odometry.',
    steps: [
      {
        at: 0,
        title: 'Spot maps a busy concourse',
        body: 'Its cameras see pillars, benches, and a stream of people. Structure is added to the map as it comes into view.',
        view: 'vggt',
        shot: { position: [-15, 8.5, 12], target: [-6, 0, 0.5] },
      },
      {
        at: 6,
        title: 'A rigid map remembers every passer-by',
        body: 'If moving points are mapped as obstacles, each person leaves a trail of ghost cells. The planner finds the concourse blocked and Spot stops.',
        view: 'baseline',
        shot: { position: [-3, 18, 11], target: [-2.5, 0, 0] },
      },
      {
        at: 13,
        title: 'VGGT-Ω flags what moves',
        body: 'Its features separate moving people from static structure. Ghost cells clear and the planner sees the real free space.',
        view: 'vggt',
        shot: { position: [3, 15, 12], target: [-1, 0, 0] },
      },
      {
        at: 19,
        title: 'Turning in place',
        body: 'Rotating on the spot gives almost no parallax, which troubles odometry that triangulates features. A feed-forward model still predicts pose and depth.',
        view: 'vggt',
        shot: { position: [5.6, 3.2, 5.6], target: [2, 0.6, 0.6] },
      },
      {
        at: 25,
        title: 'On to the goal',
        body: 'The map holds only structure, so the path stays short and smooth while people keep moving.',
        view: 'vggt',
        shot: { position: [13, 11, 10], target: [4, 0, -2] },
      },
    ],
  },
  {
    id: 'drone',
    short: 'Aerial inspection',
    category: 'Aerial · inspection',
    title: 'Inspecting a spinning wind turbine',
    hook: 'Drones carry little sensing, hover with little parallax, and inspect machines that keep moving.',
    robot: 'Skydio X2',
    duration: 32,
    baselineLabel: 'Rigid SfM',
    outputStep: 0,
    supplies: ['Depth with little parallax', 'Dynamic scenes', 'Lightweight variant'],
    missing: 'On-board speed is unknown: the paper reports only large-batch GPU runtimes.',
    steps: [
      {
        at: 0,
        title: 'Orbit and capture',
        body: 'The drone spirals around the tower keeping only camera frames. Each frustum marks one captured view.',
        view: 'vggt',
        shot: { position: [44, 22, 40], target: [0, 15, 0] },
      },
      {
        at: 7,
        title: 'Hovering beside the blades',
        body: 'Hovering means almost no camera translation. Triangulation needs a baseline; a learned model still predicts depth from each view.',
        view: 'vggt',
        shot: { position: [27, 27, 30], target: [3, 20.5, 3] },
      },
      {
        at: 12,
        title: 'Rigid reconstruction smears the rotor',
        body: 'Treated as static, the spinning blades are averaged into a disc of noise and the hub is lost.',
        view: 'baseline',
        shot: { position: [5, 21, 34], target: [0, 21, 2] },
      },
      {
        at: 17,
        title: 'Blades and tower, kept apart',
        body: 'VGGT-Ω reconstructs the moving blades frame by frame, apart from the still tower, so a defect can be pinned to a blade.',
        view: 'vggt',
        shot: { position: [27, 22, 29], target: [4, 17, 3] },
      },
      {
        at: 24,
        title: 'Light enough to fly?',
        body: 'The full model is heavy. With only register attention, 1,000 frames took 11.7 s instead of 240.2 s in the paper, at lower accuracy. Offloading to a ground station is the other route.',
        view: 'vggt',
        shot: { position: [44, 21, 40], target: [2, 14, 2] },
      },
    ],
  },
];
