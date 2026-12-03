/* eslint-disable react-refresh/only-export-components -- data module (content with JSX), not a component file */
import type { ReactNode } from 'react';

/*
 * All technical content for the "Inside VGGT-Ω" interactive diagram.
 * Source: Wang et al., "VGGT-Ω", CVPR 2026 (paper + supplement).
 * Anything not stated in the paper is flagged in a `note` (⚠) or labeled "our arithmetic / our derivation".
 */

export type Accent = 'blue' | 'violet' | 'coral' | 'green' | 'teal' | 'amber' | 'quiet' | 'indigo';

export type NodeId =
  | 'intro' | 'input' | 'patch' | 'tokens' | 'backbone' | 'frameattn' | 'globalattn' | 'regattn'
  | 'camhead' | 'depthhead' | 'camout' | 'depthout' | 'pointmap' | 'vla' | 'robot' | 'data' | 'selfsup';

export interface NodeDetail {
  tag: string;
  accent: Accent;
  title: string;
  body: ReactNode;
  formula?: string;
  paper?: readonly string[];
  course?: ReactNode;
  robot?: ReactNode;
  note?: ReactNode;
}

export const MODEL_SIZES = [
  { name: '200M', blocks: 12, width: 384 },
  { name: '500M', blocks: 12, width: 768 },
  { name: '1B', blocks: 24, width: 1024 },
  { name: '10B', blocks: 16, width: 4096 },
] as const;

export const DETAILS: Record<NodeId, NodeDetail> = {
  intro: {
    tag: 'Start here', accent: 'violet', title: 'Click any block',
    body: (
      <>
        <p>This diagram follows one batch of frames through VGGT-Ω, from pixels to camera poses and depth, and then into a robot’s localization, mapping, and planning stack.</p>
        <ul>
          <li><strong>Architecture</strong>: the inference path.</li>
          <li><strong>Training view</strong>: losses, data, and self-supervision.</li>
          <li><strong>What changed vs VGGT</strong>: the paper’s innovations, highlighted.</li>
        </ul>
        <p>Press <strong>Play</strong> for a narrated walkthrough.</p>
      </>
    ),
  },
  input: {
    tag: 'Input', accent: 'blue', title: 'Input frames',
    body: <p>A set of <strong>N RGB images</strong> of a scene: unordered photos or video frames, static or dynamic. Frame I₁ is the <strong>reference frame</strong>. Every predicted pose and depth is expressed in the first camera’s coordinate system.</p>,
    paper: ['Training: 1–24 frames per sample, aspect ratio 0.33–1.33, ~512×512 image area', 'Benchmark inference: 512×336 input', 'About 1250 frames fit on one 80 GB A100; DA3 runs out of memory near 750'],
    course: 'Classical SfM would start by detecting and matching keypoints across these images. Here the raw images go straight into the network.',
    robot: 'A robot feeds in keyframes from its onboard camera. Because I₁ defines the world frame, the first keyframe acts as the map origin.',
  },
  patch: {
    tag: 'Encoder', accent: 'blue', title: 'Patch embedding (ViT, DINOv3 init)',
    body: <p>Each image is split into <strong>16×16-pixel patches</strong>, and each patch becomes one token vector. The backbone is initialized from <strong>DINOv3</strong>, a self-supervised vision model, so it already understands visual features before it learns any 3D.</p>,
    paper: ['512×336 input → 32×21 = 672 image tokens per frame (our arithmetic)', '16-px patches give ~25% fewer tokens than VGGT’s 14-px patches, the main source of the speedup', 'Training from scratch reaches similar results but needs 4–8× more iterations'],
    course: 'The feature-extraction stage of the pipeline, except the features are dense learned embeddings instead of SIFT keypoints.',
  },
  tokens: {
    tag: 'Tokens', accent: 'violet', title: 'Per-frame token set',
    body: (
      <>
        <p>Each frame contributes <strong>H′W′ + 17 tokens</strong>:</p>
        <ul>
          <li><strong className="ivo-c-blue">H′W′ image tokens</strong>, one per patch.</li>
          <li><strong className="ivo-c-teal">1 camera token</strong>, which collects what is needed for this frame’s pose and FoV.</li>
          <li><strong className="ivo-c-violet">16 registers</strong> (“scene tokens”), a compact scene summary used for cross-frame exchange.</li>
        </ul>
        <p>A learnable embedding marks each frame as <strong>reference or non-reference</strong>. There is no frame-index embedding, so apart from the reference, frame order does not matter.</p>
      </>
    ),
    course: 'Earlier ViT work used registers as scratch space and threw them away. VGGT-Ω keeps them and uses them, both inside the model and as features for other tasks.',
    robot: 'Because order doesn’t matter, a robot can pass keyframes in any order, for example after loop-closure retrieval. Only the reference frame has to be chosen.',
  },
  backbone: {
    tag: 'Backbone', accent: 'indigo', title: 'Alternating-attention backbone',
    body: <p>A stack of <strong>L transformer blocks</strong>. Each block pairs a <strong>frame-wise</strong> attention layer with a <strong>cross-frame</strong> layer, which is either global attention or register attention. Frame layers reason about one image; cross-frame layers share information between images. The heads read features from <strong>four layers</strong> of the backbone.</p>,
    paper: ['Block count and width depend on the model size selector', 'Frame-wise attention keeps the model permutation-equivariant and lets it accept any number of frames'],
    course: 'This is where epipolar geometry and triangulation happen implicitly. No fundamental matrix is ever computed; the attention layers learn the correspondences.',
    note: 'The paper says 25% of the global layers become register layers, but as far as we found it does not say which positions in the stack they occupy. The diagram does not imply an order.',
  },
  frameattn: {
    tag: 'Attention', accent: 'indigo', title: 'Frame attention',
    body: (
      <>
        <p>Self-attention <strong>within a single frame</strong>: the image tokens, camera token, and registers of one image attend to each other. This is per-image understanding: surfaces, edges, and monocular depth cues.</p>
        <p>It has a second job too. After a register layer, frame attention is how <strong>image tokens receive the information</strong> the registers gathered from other frames.</p>
      </>
    ),
    course: 'Comparable to single-image reasoning such as monocular depth estimation, done inside each view.',
  },
  globalattn: {
    tag: 'Attention', accent: 'indigo', title: 'Global attention',
    body: <p><strong>Every token in every frame</strong> attends to every other token. This is the most expressive way to share information across views, so a patch in frame 1 can find its match in frame 7 directly. It is also the most expensive: cost grows with the square of N × (tokens per frame).</p>,
    paper: ['Used in 75% of the cross-frame layers', 'A matching loss on the last attention layer teaches tokens of the same 3D point to be similar'],
    course: 'The closest learned analogue to correspondence search. Instead of matching descriptors and filtering with RANSAC on the epipolar constraint, attention weights link patches that see the same 3D point.',
  },
  regattn: {
    tag: 'New in VGGT-Ω', accent: 'violet', title: 'Register attention',
    body: (
      <>
        <p>In these layers, <strong>“self-attention is restricted to the registers of all frames”</strong>. Only the 16 registers per frame talk across frames. Image and camera tokens skip this layer and pick up the shared information in the next frame-attention layer.</p>
        <p>The registers act as a <strong>bottleneck</strong>: each frame summarizes itself into its registers, the registers exchange information globally, and the summary is passed back to the image tokens.</p>
      </>
    ),
    paper: ['25% of global layers replaced: no measurable accuracy drop', 'Saves ~23% backbone training FLOPs and ~16% memory', 'Point error 0.071 (global only) → 0.073 (25% register)', 'Replacing all layers cuts FLOPs to ~6%, but accuracy suffers', 'Inference: 20–25% speedup from register layers'],
    course: 'Similar in spirit to a SLAM back end that shares compact keyframe summaries instead of every pixel. The registers are a learned, compressed global scene state.',
    robot: 'Cheaper cross-frame exchange means more frames fit in one pass on the same GPU, which matters for long robot trajectories.',
  },
  camhead: {
    tag: 'Head', accent: 'teal', title: 'Camera head',
    body: (
      <>
        <p>A <strong>lightweight transformer</strong> runs over the camera tokens and registers of all frames. An MLP on each updated camera token then outputs that frame’s camera parameters.</p>
        <p>The paper is explicit: <strong>“Unlike VGGT, our camera head predicts camera parameters in a single pass, without iterative refinement.”</strong></p>
      </>
    ),
    paper: ['ReLU activation on the focal / FoV output; no activation on quaternion or translation (following VGGT)', 'Loss: ℓ1, found more stable than VGGT’s Huber loss', 'Adding back iterative refinement and RGB injection would gain ~4–6% AUC@3°, but the authors chose simplicity'],
    course: 'Replaces the PnP / incremental registration step of SfM. Each camera’s pose is regressed directly instead of solved from 2D–3D matches.',
  },
  depthhead: {
    tag: 'Head · changed', accent: 'coral', title: 'Shared dense head',
    body: <p>One dense head produces a <strong>depth map and a confidence map</strong> for every frame. It keeps VGGT’s early <strong>low-resolution DPT</strong> layers. Above 1/4 resolution, the expensive convolutions are replaced by an <strong>MLP that outputs 2·u² channels (u = 4)</strong>, which <strong>pixel shuffle</strong> rearranges into a 4× larger two-channel map (depth, confidence).</p>,
    formula: 'MLP: C → 2·4² = 32 channels → pixel shuffle → 2 channels at 4× resolution',
    paper: ['Output channels: depth + confidence', 'The three architecture changes together bring training memory to about 30% of VGGT’s', 'A fully MLP decoder produced blocky patch artifacts outdoors (sky, distant structure), so a few conv layers were kept'],
    course: 'Like a dense stereo / MVS stage, but predicted directly. The confidence channel plays the role of a per-pixel uncertainty, as in sensor fusion.',
  },
  camout: {
    tag: 'Output', accent: 'teal', title: 'Camera parameters gᵢ ∈ ℝ⁹',
    body: (
      <>
        <p>The paper defines each camera as <strong>“the concatenation of the rotation quaternion qᵢ ∈ ℝ⁴, the translation vector tᵢ ∈ ℝ³, and the field of view fᵢ ∈ ℝ²”</strong>.</p>
        <p>Rotation and translation are the <strong>extrinsics</strong>, relative to frame 1. The two FoV values, with the principal point at the image center, define the <strong>intrinsics</strong>.</p>
      </>
    ),
    formula: 'f_x = (W/2) / tan(FoV_x/2),  f_y = (H/2) / tan(FoV_y/2),  c = (W/2, H/2)',
    note: <>This focal-length formula is the standard pinhole relation (our derivation); the paper does not write it out. Ground-truth scale is normalized by the mean distance of 3D points to the origin, so translation is <strong>not metric</strong>.</>,
    robot: 'This gives the robot its trajectory (localization). Metric scale has to come from another source, such as an IMU, wheel odometry, or a known object size.',
  },
  depthout: {
    tag: 'Output', accent: 'coral', title: 'Depth map + confidence',
    body: (
      <>
        <p>For every pixel of every frame: a <strong>depth value</strong> along the camera’s viewing axis and a <strong>confidence</strong>. The depth loss uses aleatoric-uncertainty weighting, so the model learns to report low confidence where it is unsure.</p>
        <p>For dynamic scenes, only depth and cameras are predicted. There are no motion masks and no dynamic point maps.</p>
      </>
    ),
    paper: ['Depth loss terms: uncertainty-weighted, gradient-consistency, and a relative-scale term'],
    robot: 'Confidence lets a mapping or planning module drop unreliable pixels before inserting them into an occupancy map.',
  },
  pointmap: {
    tag: 'Derived', accent: 'quiet', title: '3D point map (derived)',
    body: <p>VGGT-Ω does <strong>not</strong> predict point maps: <strong>“The point maps can thus be inferred from the depth maps and the camera parameters via unprojection.”</strong> Each pixel is back-projected into 3D with the intrinsics, then moved into the reference frame with the pose.</p>,
    formula: 'X_cam = D(u,v) · K⁻¹ [u, v, 1]ᵀ  →  X_world = Rᵀ (X_cam − t)',
    paper: ['The point loss (×0.5) is computed on these unprojected points, so geometric consistency is still trained'],
    note: 'The world-to-camera vs camera-to-world convention for (R, t) is assumed here from VGGT. Check the released code before relying on the exact form. Tab 4 explores this interactively.',
    course: 'This is the reverse of the projection x = K[R|t]X from the camera-models lecture: the same geometry run backwards, with depth supplying the missing scale.',
  },
  vla: {
    tag: 'Beyond geometry', accent: 'violet', title: 'Registers as scene features',
    body: (
      <>
        <p>Because registers summarize the whole scene, the paper reuses them outside reconstruction:</p>
        <ul>
          <li><strong>Robot manipulation</strong>: frozen VGGT-Ω scene tokens fed into OpenVLA-OFT raise LIBERO average success from <strong>97.1% to 98.5%</strong>.</li>
          <li><strong>Language alignment</strong>: registers aligned with text through a contrastive loss, with no reported loss of geometric quality.</li>
        </ul>
      </>
    ),
    robot: 'This is the clearest robot-system link in the paper: the same perception backbone that gives poses and depth also gives a compact, 3D-aware state for a policy.',
  },
  robot: {
    tag: 'Robot system', accent: 'green', title: 'Where the geometry goes',
    body: (
      <ul>
        <li><strong>Localization</strong>: camera poses give the trajectory.</li>
        <li><strong>Mapping</strong>: point maps from all frames, in one frame, form a dense map.</li>
        <li><strong>Planning</strong>: depth and confidence reveal free space and obstacles.</li>
        <li><strong>Manipulation</strong>: 3D points and register features feed grasping or policies.</li>
      </ul>
    ),
    note: 'The paper notes that bundle adjustment is still more precise in well-conditioned settings and that feed-forward output can initialize it. A practical robot stack could use VGGT-Ω as a fast front end and BA or SLAM as a back end.',
    robot: 'This mapping to robot modules is our team’s framing. The paper itself demonstrates the VLA result and suggests BA initialization.',
  },
  data: {
    tag: 'Training', accent: 'amber', title: 'Training data and annotation',
    body: (
      <>
        <p>About <strong>4M sequences</strong>, over 15× VGGT’s count: ~3M from public datasets (e.g. ScanNet, Co3Dv2, DL3DV, Hypersim, TartanAir, Waymo), plus internal data, plus <strong>0.8M sequences auto-annotated</strong> from ~40M internet videos.</p>
        <p>The annotation pipeline is classical SfM: VLM pre-filter → mask movable objects (Grounding DINO) → match with SIFT, SuperPoint+SuperGlue and ALIKED+LightGlue → <strong>COLMAP bundle adjustment</strong> → patch-based MVS depth → multi-view consistency and learned quality filters.</p>
      </>
    ),
    paper: ['Result: ~200K dynamic + ~600K static scenes', 'On a Sintel subset the pipeline reaches 96.4% AUC@30° vs MegaSaM’s 62.1%', 'Recommended mix: ~80% synthetic / 20% real per epoch'],
    course: 'Classical geometry (matching, RANSAC, BA) is the teacher, and the network learns to reproduce it in a single pass.',
  },
  selfsup: {
    tag: 'Training', accent: 'amber', title: 'Self-supervised teacher–student',
    body: (
      <>
        <p>Starting from the supervised checkpoint, a <strong>student</strong> (trained by gradients) and a <strong>teacher</strong> (an exponential moving average of the student) see differently augmented versions of the same unlabeled video: color jitter, blur, 90° rotations, patch masking, and <strong>frame reordering</strong>, which changes the reference frame.</p>
        <p>The student learns to match the teacher’s features and predictions, with the camera and depth heads <strong>frozen</strong> to prevent collapse.</p>
      </>
    ),
    formula: 'θ_T ← m·θ_T + (1 − m)·θ_S,   m = 0.999',
    paper: ['18M unlabeled videos', 'Replacing 10% of supervised steps lowered point error 0.073 → 0.070', 'Helps generalization; changes benchmark numbers little'],
    course: 'Frame reordering forces consistency under a change of reference frame, the same coordinate-transform idea as re-anchoring a SLAM map.',
  },
};

/* ---------- Narrated walkthrough ---------- */
export interface FlowStep {
  nodes: readonly NodeId[];
  edges: readonly string[];
  caption: string;
  /** Spoken script: what the team records (or the computer voice reads as a fallback). */
  narration: string;
}

export const FLOW_STEPS: readonly FlowStep[] = [
  { nodes: ['input'], edges: [], caption: 'N frames enter. Frame 1 is the reference that defines the world coordinate frame.',
    narration: 'A robot’s camera captures a set of images. VGGT-Omega takes any number of them at once, from static or dynamic scenes. The first frame is the reference: every pose and depth the model predicts is expressed in that first camera’s coordinate frame.' },
  { nodes: ['patch'], edges: ['e1'], caption: 'Each image is cut into 16×16 patches and encoded by the DINOv3-initialized ViT.',
    narration: 'Each image is cut into sixteen by sixteen pixel patches, and each patch becomes a token. The encoder starts from DINOv3, a self-supervised vision model, so it already understands visual features before it learns anything about 3D.' },
  { nodes: ['tokens'], edges: ['e2'], caption: 'Each frame gets its image tokens, plus 1 camera token and 16 registers.',
    narration: 'Every frame contributes its image tokens, plus one camera token and sixteen register tokens. The camera token will become this frame’s pose and field of view. The registers are a compact summary of the scene that the frames use to share information.' },
  { nodes: ['frameattn'], edges: ['e3'], caption: 'Frame attention: each image reasons about itself.',
    narration: 'Inside the backbone, frame attention lets the tokens of one image talk only to each other. This is single-image reasoning: surfaces, edges, and depth cues within one view.' },
  { nodes: ['globalattn', 'regattn'], edges: [], caption: 'Cross-frame layer: global attention (all tokens) or register attention (registers only).',
    narration: 'Next comes a cross-frame layer. In most of these layers, global attention connects every token in every frame. In one quarter of them, only the registers talk across frames. That bottleneck saves about twenty-three percent of the backbone’s training compute, with almost no loss in accuracy.' },
  { nodes: ['backbone'], edges: [], caption: 'Steps 4–5 repeat L times. Features from four layers are passed to the heads.',
    narration: 'These two kinds of layers alternate through the whole backbone. Along the way, attention learns which patches in different images see the same 3D point. In classical Structure from Motion, that is the job of feature matching and epipolar geometry.' },
  { nodes: ['camhead', 'depthhead'], edges: ['e4', 'e5'], caption: 'Camera head (camera tokens + registers) and dense head (image tokens) decode in a single pass.',
    narration: 'Two heads decode the result in a single pass. The camera head reads the camera tokens and the registers. The dense head turns the image tokens into a dense map, using a light MLP and pixel shuffle instead of heavy convolutions.' },
  { nodes: ['camout', 'depthout'], edges: ['e6', 'e7'], caption: 'Outputs: a 9-D camera per frame, plus per-pixel depth and confidence.',
    narration: 'For each frame, the model outputs nine camera numbers: a rotation quaternion, a translation, and two field-of-view angles. It also outputs a depth value and a confidence for every pixel.' },
  { nodes: ['pointmap'], edges: ['e8', 'e9'], caption: '3D points are computed by unprojecting depth with the camera, not predicted.',
    narration: '3D points are not predicted directly. Each pixel is lifted into 3D using its depth and the camera intrinsics, then moved into the reference frame with the camera pose. This is the camera projection model, run in reverse.' },
  { nodes: ['vla'], edges: ['e11'], caption: 'Registers can also feed a robot policy as compact scene features.',
    narration: 'The registers are useful on their own. Fed into a vision-language-action robot policy, they raised the success rate on the LIBERO manipulation benchmark from ninety-seven point one to ninety-eight point five percent.' },
  { nodes: ['robot'], edges: ['e10', 'e12'], caption: 'The robot uses the geometry for localization, mapping, planning, and manipulation.',
    narration: 'Finally, the geometry reaches the robot. Camera poses give localization, point maps build the map, and depth with confidence shows free space for planning and manipulation. For the highest precision, these outputs can also initialize bundle adjustment.' },
];

/* ---------- Evidence charts ---------- */
export interface EvidenceChart {
  title: string;
  metric: string;
  max: number;
  decimals: number;
  rows: readonly (readonly [label: string, value: number, accent: Accent])[];
  takeaway: string;
}

export const EVIDENCE: readonly EvidenceChart[] = [
  { title: 'Register attention is nearly free', metric: 'Point error · lower is better', max: 0.09, decimals: 3,
    rows: [['Global attention only', 0.071, 'indigo'], ['25% register attention', 0.073, 'violet']],
    takeaway: 'A 0.002 change in error, for ~23% fewer backbone training FLOPs and ~16% less memory. Replacing every layer cuts FLOPs to ~6% but hurts accuracy.' },
  { title: 'One dense head + multi-task losses', metric: 'Point error · lower is better', max: 0.09, decimals: 3,
    rows: [['No point / match losses', 0.078, 'quiet'], ['Ω: one head + all losses', 0.073, 'coral'], ['VGGT-style multi-head', 0.070, 'indigo']],
    takeaway: 'The extra losses recover most of the multi-head accuracy while keeping one head and the memory savings.' },
  { title: 'Self-supervision on unlabeled video', metric: 'Point error · lower is better', max: 0.09, decimals: 3,
    rows: [['Supervised only', 0.073, 'quiet'], ['+10% self-supervised steps', 0.070, 'amber']],
    takeaway: 'Swapping 10% of supervised steps for teacher–student training on unlabeled video lowers error.' },
  { title: 'Data scaling', metric: 'Point error as training sequences grow in 10× steps', max: 0.3, decimals: 3,
    rows: [['Fewest sequences', 0.275, 'quiet'], ['Most sequences', 0.073, 'violet']],
    takeaway: 'Error keeps falling as data grows; the authors suggest a power law may describe the trend. Only the endpoints are shown.' },
  { title: 'Camera accuracy on Sintel (dynamic)', metric: 'AUC@3° · higher is better', max: 45, decimals: 1,
    rows: [['DA3', 16.2, 'quiet'], ['MegaSaM', 22.5, 'quiet'], ['VGGT-Ω 1B', 35.3, 'teal'], ['VGGT-Ω 10B', 40.0, 'teal']],
    takeaway: 'The 10B model reaches 40.0 vs 22.5 for the best baseline, the paper’s headline +77%, while running ~50× faster than MegaSaM.' },
  { title: 'Depth on Sintel', metric: 'δ < 1.25 · higher is better', max: 100, decimals: 1,
    rows: [['DA3', 86.1, 'quiet'], ['VGGT-Ω 10B', 93.5, 'coral']],
    takeaway: 'AbsRel also improves, from 0.118 to 0.081.' },
];
