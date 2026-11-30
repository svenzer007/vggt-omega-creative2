import type { LucideIcon } from 'lucide-react';
import { Aperture, Boxes, Camera, Gauge, ScanLine, ShieldCheck } from 'lucide-react';
import './outputs.css';

type Status = 'predicted' | 'derived' | 'feature';
const STATUS: Record<Status, string> = { predicted: 'Predicted', derived: 'Derived', feature: 'Feature output' };

interface Card {
  icon: LucideIcon;
  title: string;
  status: Status;
  accent: 'blue' | 'violet' | 'coral' | 'green';
  plain: string;
  what: string;
  read: string;
  robot: string;
  visual: 'K' | 'pose' | 'depth' | 'points' | 'conf' | 'tokens';
}

const CARDS: readonly Card[] = [
  { icon: Aperture, title: 'Camera intrinsics',
    plain: 'The camera’s lens settings: how zoomed in it is, and where the centre of the picture is.', status: 'derived', accent: 'blue', visual: 'K',
    what: 'How the camera maps 3D to pixels: focal lengths fₓ, f_y and principal point (cₓ, c_y), packed into K.',
    read: 'VGGT-Ω predicts two field-of-view angles per image. The official code turns them into fₓ = (W/2)/tan(FoV_w/2), and places the principal point at the image centre rather than predicting it.',
    robot: 'Needed to turn pixels into real-world measurements: no K, no 3D.' },
  { icon: Camera, title: 'Camera extrinsics (poses)',
    plain: 'Where each photo was taken from, and which way the camera was pointing.', status: 'predicted', accent: 'violet', visual: 'pose',
    what: 'Each camera’s rotation (a quaternion) and translation, relative to the first image.',
    read: 'Predicted as 4 + 3 numbers per frame. In the code [R | t] is camera-from-world (OpenCV axes), so the camera sits at C = −Rᵀt. Scale is relative, not metres.',
    robot: 'Localization: where the robot was, and which way it faced, for each image.' },
  { icon: Gauge, title: 'Depth map',
    plain: 'How far away the surface behind each pixel is.', status: 'predicted', accent: 'coral', visual: 'depth',
    what: 'A distance for every pixel, from the camera to the surface it sees.',
    read: 'Shown as a colour map: warm = near, dark blue = far. One per input image, at the model’s working resolution.',
    robot: 'Obstacle avoidance and free-space detection in front of the robot.' },
  { icon: ScanLine, title: 'Point map',
    plain: 'Every pixel turned into a dot in 3D space. All the dots together make a 3D model of the scene.', status: 'derived', accent: 'green', visual: 'points',
    what: 'The 3D (x, y, z) position of every pixel. All frames together form the point cloud.',
    read: 'Not a separate network output. The paper says point maps “can thus be inferred” by unprojecting depth with the camera, which is exactly what the inspector below does.',
    robot: 'A 3D map to plan paths in and to pick grasp points from.' },
  { icon: ShieldCheck, title: 'Confidence map',
    plain: 'How sure the model is about each pixel’s depth.', status: 'predicted', accent: 'blue', visual: 'conf',
    what: 'The dense head’s second channel: how certain the model is about each pixel’s depth.',
    read: 'Higher = more trustworthy. It is learned through an uncertainty-weighted depth loss. The paper doesn’t list where it tends to be low, so check the real sample: the threshold slider shows which pixels go first.',
    robot: 'Decide which geometry to trust before it goes into the map.' },
  { icon: Boxes, title: 'Scene tokens (registers)',
    plain: 'A compact summary of the whole scene that other AI models, such as robot policies, can read.', status: 'feature', accent: 'violet', visual: 'tokens',
    what: 'The code also returns camera_and_register_tokens: per frame, 1 camera token and 16 register tokens that summarise the scene.',
    read: 'Not geometry: compact learned features. A text-aligned checkpoint additionally returns a text-alignment embedding.',
    robot: 'In the paper, frozen register tokens fed to a robot policy (OpenVLA-OFT) raised LIBERO success from 97.1% to 98.5%.' },
];

function Mini({ kind }: { kind: Card['visual'] }) {
  switch (kind) {
    case 'K': return <code className="out-mini-k">[fₓ 0 cₓ]<br />[0 f_y c_y]<br />[0 0 1]</code>;
    case 'pose': return (
      <svg viewBox="0 0 120 56" className="out-mini" aria-hidden="true">
        <path d="M8 46 C40 30 70 30 112 14" fill="none" stroke="#2c3958" strokeDasharray="3 3" />
        {[[14, 43, -18], [52, 32, -8], [92, 20, -16]].map(([x, y, r], k) => (
          <g key={k} transform={`translate(${x} ${y}) rotate(${r})`}><path d="M0 0 L12 -6 L12 6 Z" fill="none" stroke={['#83d8ff', '#9f8cff', '#67e2bd'][k]} strokeWidth="1.6" /><circle r="2" fill={['#83d8ff', '#9f8cff', '#67e2bd'][k]} /></g>
        ))}
      </svg>);
    case 'depth': return <div className="out-mini out-mini-depth" aria-hidden="true" />;
    case 'conf': return <div className="out-mini out-mini-conf" aria-hidden="true" />;
    case 'points': return (
      <svg viewBox="0 0 120 56" className="out-mini" aria-hidden="true">
        {Array.from({ length: 70 }, (_, k) => { const x = 10 + ((k * 37) % 100); const y = 10 + ((k * 23) % 38) + (x > 60 ? -6 : 4); return <circle key={k} cx={x} cy={y} r="1.6" fill={k % 3 ? '#67e2bd' : '#83d8ff'} opacity={0.4 + (k % 5) * 0.12} />; })}
      </svg>);
    default: return (
      <div className="out-mini out-mini-tokens" aria-hidden="true"><i className="cam" />{Array.from({ length: 16 }, (_, k) => <i key={k} />)}</div>);
  }
}

export function OutputCards() {
  return (
    <div className="out-cards">
      {CARDS.map((c) => (
        <article key={c.title} className={`info-card accent-${c.accent} out-card`}>
          <div className="card-topline">
            <span className="icon-box"><c.icon size={18} aria-hidden="true" /></span>
            <span className={`out-pill k-${c.status}`}>{STATUS[c.status]}</span>
          </div>
          <div className="out-card-visual"><Mini kind={c.visual} /></div>
          <h3>{c.title}</h3>
          <div className="card-body">
            <p className="out-card-plain">{c.plain}</p>
            <p>{c.what}</p>
            <p className="out-card-read"><b>How to read it:</b> {c.read}</p>
            <p className="out-limit-robot"><b>Robot use:</b> {c.robot}</p>
          </div>
        </article>
      ))}
    </div>
  );
}

const GLANCE = [
  { head: 'You give it', items: [['A few photos of a scene', 'any number, in any order; the first one is the reference']], tone: 'in' },
  { head: 'The network predicts, for each photo', items: [['A camera', '9 numbers: rotation, position, field of view'], ['A depth map', 'how far away every pixel is'], ['A confidence map', 'how sure it is about each pixel']], tone: 'pred' },
  { head: 'Geometry turns those into', items: [['Intrinsics K', 'the lens model'], ['A pose [R | t]', 'where the camera is in the scene'], ['A 3D point cloud', 'every pixel placed in 3D']], tone: 'derived' },
  { head: 'So a robot can', items: [['Localize', 'know where it was for each photo'], ['Avoid obstacles', 'see free space and walls'], ['Map and grasp', 'plan in a 3D model'], ['Decide what to trust', 'skip uncertain pixels']], tone: 'robot' },
] as const;

export function OutputsAtAGlance() {
  return (
    <ol className="out-glance" aria-label="VGGT-Ω outputs at a glance">
      {GLANCE.map((g, k) => (
        <li key={g.head} className={`t-${g.tone}`}>
          <span className="out-glance-head">{g.head}</span>
          {g.items.map(([a, b]) => <div key={a}><b>{a}</b><small>{b}</small></div>)}
          {k < GLANCE.length - 1 && <i aria-hidden="true">→</i>}
        </li>
      ))}
    </ol>
  );
}

export function NotProduced() {
  const items = [
    ['Metric scale', 'Scale is normalised in training: outputs are relative, not metres.'],
    ['Point tracks', 'VGGT’s tracking head was removed in VGGT-Ω.'],
    ['Motion masks', 'Dynamic scenes get depth + cameras only; no masks or dynamic point maps.'],
    ['Lens distortion', 'The camera has no distortion terms, so undistort fisheye images first.'],
  ];
  return (
    <div className="out-notproduced" aria-label="Quantities VGGT-Ω does not output">
      <span className="out-np-title">Not produced</span>
      {items.map(([t, d]) => <div key={t}><b>{t}</b><small>{d}</small></div>)}
    </div>
  );
}
