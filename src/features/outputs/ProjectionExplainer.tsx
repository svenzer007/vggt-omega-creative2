import { GeometryVisual } from '../../components/Visuals';
import './outputs.css';

const STEPS = [
  { tag: '1', title: 'Pixel', eq: 'x̃ = [u, v, 1]ᵀ', note: 'homogeneous pixel coordinates' },
  { tag: '2', title: 'Viewing ray', eq: 'r = K⁻¹ x̃', note: 'undo the intrinsics: a 3D direction with z = 1' },
  { tag: '3', title: 'Camera point', eq: 'X_cam = d · K⁻¹ [u, v, 1]ᵀ', note: 'depth d says how far along the ray' },
  { tag: '4', title: 'World point', eq: 'X_world = Rᵀ (X_cam − t)', note: 'undo the pose: into the reference (frame 0) coordinates' },
];

export function ProjectionExplainer() {
  return (
    <div className="out-explainer">
      <div className="out-explainer-grid">
        <figure className="research-figure out-explainer-fig">
          <div className="figure-canvas"><GeometryVisual /></div>
          <figcaption><strong>Pinhole camera, run backwards</strong><span>Forward, the camera maps a 3D point to a pixel: x̃ ∝ K (R X_world + t). Depth is the piece the image loses, and the piece VGGT-Ω predicts back.</span></figcaption>
        </figure>
        <ol className="out-steps">
          {STEPS.map((s) => (
            <li key={s.tag}>
              <span className="out-step-tag">{s.tag}</span>
              <div><strong>{s.title}</strong><code>{s.eq}</code><small>{s.note}</small></div>
            </li>
          ))}
        </ol>
      </div>

      <div className="out-explainer-notes">
        <div className="out-note-card">
          <b>Which convention?</b>
          <p>Course notes often write the pose camera-to-world: X_world = R_c→w X_cam + t_c→w. The paper doesn’t state a convention, but the official VGGT-Ω code documents its extrinsics as <em>camera-from-world</em> in OpenCV axes (x right, y down, z forward). We follow the code, so we invert: R_c→w = Rᵀ, and t_c→w = −Rᵀt, which is also the camera’s position. Same geometry, different bookkeeping.</p>
        </div>
        <div className="out-note-card">
          <b>Why consistency matters</b>
          <p>In VGGT-Ω the point map <em>is</em> depth + camera, so those two always agree. The point loss trains them to be right in 3D together. The real test is across views: a point lifted from frame i, projected into frame j, should land where frame j’s own depth says the surface is. The authors use this kind of multi-view consistency check to filter their training data. For a robot, failing it means walls appear twice and obstacles appear where there are none.</p>
        </div>
      </div>
    </div>
  );
}
