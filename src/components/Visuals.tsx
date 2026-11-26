import { Camera, CircleDot, Image, Layers3, ScanLine } from 'lucide-react';

const points = [
  [286, 54], [310, 63], [337, 50], [361, 71], [392, 57], [416, 88], [302, 92], [330, 107],
  [357, 98], [385, 112], [410, 123], [284, 132], [318, 142], [347, 133], [379, 151], [408, 158],
  [299, 176], [329, 165], [356, 185], [389, 178], [421, 195], [320, 206], [350, 218], [382, 207],
];

export function ReconstructionVisual() {
  return (
    <svg className="concept-svg reconstruction-svg" viewBox="0 0 500 310" role="img" aria-label="Three image frames and camera rays converging into a colored 3D point field">
      <defs>
        <linearGradient id="frameFill" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#172449" />
          <stop offset="1" stopColor="#0d1225" />
        </linearGradient>
        <radialGradient id="cloudGlow">
          <stop stopColor="#8277ff" stopOpacity=".25" />
          <stop offset="1" stopColor="#8277ff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="358" cy="142" r="135" fill="url(#cloudGlow)" />
      {[42, 92, 142].map((y, index) => (
        <g key={y} transform={`translate(${index * 10} ${y})`}>
          <rect x="22" y="0" width="116" height="76" rx="8" fill="url(#frameFill)" stroke={index === 1 ? '#83d8ff' : '#39456b'} />
          <path d="M31 58 57 35l18 15 20-24 34 32" fill="none" stroke={index === 1 ? '#83d8ff' : '#65729a'} strokeWidth="2" />
          <circle cx={index === 2 ? 101 : 91} cy={index === 0 ? 24 : 30} r="7" fill="#ff8270" opacity=".86" />
          <text x="32" y="17" fill="#8f9ab8" fontSize="8" letterSpacing="1.2">VIEW {index + 1}</text>
        </g>
      ))}
      <g className="ray-bundle" fill="none" stroke="#6e7cff" strokeOpacity=".28">
        <path d="M148 116 302 92" /><path d="M148 136 338 133" /><path d="M158 174 379 151" /><path d="M168 220 350 218" />
      </g>
      <g className="camera-frustum" stroke="#83d8ff" fill="none" strokeWidth="1.5">
        <path d="m221 151 30-23v46zM251 128l25-11M251 174l25 12" />
        <circle cx="219" cy="151" r="3" fill="#83d8ff" />
      </g>
      <g>
        {points.map(([cx, cy], index) => (
          <circle
            className="cloud-point"
            key={`${cx}-${cy}`}
            cx={cx}
            cy={cy}
            r={index % 4 === 0 ? 3.6 : 2.5}
            fill={index % 5 === 0 ? '#ff8270' : index % 3 === 0 ? '#9f8cff' : '#8cecff'}
            style={{ animationDelay: `${index * -90}ms` }}
          />
        ))}
      </g>
      <path d="M279 235h152M279 235v-27M279 235l-19 12" stroke="#455071" strokeWidth="1" />
      <text x="438" y="239" fill="#64708f" fontSize="9">x</text><text x="276" y="202" fill="#64708f" fontSize="9">y</text><text x="249" y="253" fill="#64708f" fontSize="9">z</text>
      <text x="288" y="277" fill="#aeb8d3" fontSize="10" letterSpacing="1.8">GEOMETRY EMERGES ACROSS VIEWS</text>
    </svg>
  );
}

export function SfMPipelineVisual() {
  const steps = [
    { icon: Image, n: '01', title: 'Images', note: 'overlapping views' },
    { icon: CircleDot, n: '02', title: 'Matches', note: 'shared observations' },
    { icon: Camera, n: '03', title: 'Cameras', note: 'relative poses' },
    { icon: Layers3, n: '04', title: 'Structure', note: 'triangulated points' },
  ];
  return (
    <div className="pipeline-visual" role="img" aria-label="Structure from Motion pipeline from input images through feature matches and camera poses to 3D structure">
      {steps.map(({ icon: Icon, n, title, note }, index) => (
        <div className="pipeline-item" key={title}>
          <div className="pipeline-node"><span>{n}</span><Icon aria-hidden="true" /></div>
          <strong>{title}</strong><small>{note}</small>
          {index < steps.length - 1 && <span className="pipeline-arrow" aria-hidden="true">→</span>}
        </div>
      ))}
    </div>
  );
}

export function ArchitectureVisual() {
  return (
    <svg className="concept-svg architecture-svg" viewBox="0 0 800 350" role="img" aria-label="Simplified VGGT Omega information flow from input views through shared tokens and registers to camera and depth predictions">
      <defs>
        <linearGradient id="archBlock" x1="0" x2="1"><stop stopColor="#182249" /><stop offset="1" stopColor="#11182e" /></linearGradient>
      </defs>
      <g className="arch-inputs">
        {[45, 100, 155].map((y, i) => <rect key={y} x="35" y={y} width="105" height="70" rx="8" fill="#10172b" stroke={i === 1 ? '#83d8ff' : '#3d486b'} />)}
        <text x="50" y="32" fill="#aab5d1" fontSize="12" letterSpacing="1.5">INPUT VIEWS</text>
      </g>
      <g stroke="#5668be" strokeWidth="1.5" fill="none"><path d="M140 80h95M140 135h95M140 190h95" /></g>
      <rect x="235" y="58" width="166" height="190" rx="14" fill="url(#archBlock)" stroke="#5f6fd1" />
      <text x="264" y="91" fill="#dce4ff" fontSize="14" fontWeight="700">Shared representation</text>
      <g fill="#8cecff">{[0,1,2,3,4].map((i) => <rect key={i} x={260 + i * 24} y="116" width="14" height="14" rx="3" opacity={.45 + i * .1} />)}</g>
      <rect x="263" y="158" width="111" height="54" rx="8" fill="#211d46" stroke="#9f8cff" />
      <text x="279" y="181" fill="#cfc7ff" fontSize="11">REGISTER TOKENS</text>
      <text x="280" y="197" fill="#8e92b8" fontSize="9">global exchange</text>
      <path d="M401 153h85" stroke="#8cecff" strokeWidth="2" />
      <circle cx="442" cy="153" r="5" fill="#8cecff" />
      <rect x="486" y="71" width="125" height="164" rx="12" fill="#11192e" stroke="#4a5886" />
      <text x="508" y="100" fill="#dce4ff" fontSize="13" fontWeight="700">Shared dense</text>
      <text x="515" y="118" fill="#dce4ff" fontSize="13" fontWeight="700">prediction</text>
      <path d="M514 143h70M514 160h70M514 177h46" stroke="#546087" />
      <path d="M611 122h64M611 184h64" stroke="#8cecff" strokeWidth="1.5" />
      <g>
        <rect x="675" y="91" width="92" height="62" rx="9" fill="#102233" stroke="#52cbd7" />
        <text x="695" y="120" fill="#a9f5f6" fontSize="12" fontWeight="700">CAMERAS</text>
        <text x="690" y="136" fill="#77939f" fontSize="9">pose + intrinsics</text>
        <rect x="675" y="165" width="92" height="62" rx="9" fill="#271a32" stroke="#ff8270" />
        <text x="701" y="194" fill="#ffc1b8" fontSize="12" fontWeight="700">DEPTH</text>
        <text x="690" y="210" fill="#9f7e87" fontSize="9">per-pixel geometry</text>
      </g>
      <text x="235" y="290" fill="#7f8baa" fontSize="10">Illustrative structure — not a layer-by-layer implementation diagram</text>
    </svg>
  );
}

export function GeometryVisual() {
  return (
    <svg className="concept-svg geometry-svg" viewBox="0 0 680 380" role="img" aria-label="A selected image pixel back-projects through a camera using depth to locate a corresponding 3D point">
      <defs>
        <linearGradient id="depthMap" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#432b76" /><stop offset=".5" stopColor="#4ac2d3" /><stop offset="1" stopColor="#ffad7a" />
        </linearGradient>
      </defs>
      <g transform="translate(55 78)">
        <rect width="170" height="210" rx="10" fill="#10172b" stroke="#4d5a83" />
        <path d="M0 52h170M0 105h170M0 158h170M43 0v210M85 0v210M128 0v210" stroke="#283553" />
        <circle cx="111" cy="82" r="8" fill="#ff8270" stroke="#fff" strokeWidth="2" />
        <text x="16" y="28" fill="#aeb8d3" fontSize="11">IMAGE PLANE</text>
        <text x="123" y="76" fill="#ffc0b6" fontSize="10">pixel (u,v)</text>
      </g>
      <path d="m225 184 106 47M225 184l106-47" stroke="#7386e9" strokeOpacity=".65" />
      <g transform="translate(331 184)"><path d="m0 47 48-35v-24L0-47z" fill="#131d35" stroke="#83d8ff" /><circle cx="49" cy="0" r="6" fill="#83d8ff" /></g>
      <path d="M380 184 586 105" stroke="#ff8270" strokeWidth="2" strokeDasharray="7 6" />
      <circle cx="586" cy="105" r="9" fill="#ff8270" stroke="#ffd8d2" strokeWidth="3" />
      <circle cx="507" cy="135" r="5" fill="#9f8cff" />
      <text x="489" y="162" fill="#bcb4fb" fontSize="11">depth d</text>
      <text x="550" y="87" fill="#ffc0b6" fontSize="11">3D point X</text>
      <path d="M425 297h178M425 297v-122M425 297l-37 24" stroke="#3d496a" />
      <text x="609" y="301" fill="#66728f" fontSize="9">x</text><text x="420" y="169" fill="#66728f" fontSize="9">y</text><text x="376" y="330" fill="#66728f" fontSize="9">z</text>
      <rect x="67" y="309" width="145" height="14" rx="7" fill="url(#depthMap)" />
      <text x="67" y="343" fill="#7f8baa" fontSize="10">NEAR</text><text x="180" y="343" fill="#7f8baa" fontSize="10">FAR</text>
    </svg>
  );
}

export function LabViewerVisual() {
  return (
    <div className="lab-viewer" role="img" aria-label="Planned 3D viewer with a point cloud, coordinate axes, and estimated camera frustums">
      <div className="viewer-grid" />
      <div className="point-cluster cluster-one" /><div className="point-cluster cluster-two" /><div className="point-cluster cluster-three" />
      <div className="viewer-camera camera-one" /><div className="viewer-camera camera-two" /><div className="viewer-camera camera-three" />
      <div className="viewer-axis"><i /><i /><i /></div>
      <div className="viewer-watermark"><ScanLine size={20} aria-hidden="true" /><span>3D viewer planned for a future version</span></div>
    </div>
  );
}

export function RoboticsFlowVisual() {
  const items = ['Multi-view images', 'Geometric representation', 'Task-specific system', 'Robot action'];
  return (
    <div className="robotics-flow" role="img" aria-label="Images flow through geometric reconstruction into a separate downstream task system before any robot action">
      {items.map((item, index) => (
        <div className={`robotics-flow-item flow-${index}`} key={item}>
          <span>{String(index + 1).padStart(2, '0')}</span><strong>{item}</strong>
          {index < items.length - 1 && <i aria-hidden="true">→</i>}
        </div>
      ))}
      <p>Geometry informs downstream systems; it does not replace localization, planning, control, or safety.</p>
    </div>
  );
}
