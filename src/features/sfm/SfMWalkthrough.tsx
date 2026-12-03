import { useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  createSyntheticScene,
  findObservation,
  generateObservations,
  pixelToWorldRay,
  projectPoint,
  refinePointReprojection,
  triangulateTwoViews,
  type CameraModel,
  type Landmark,
  type Observation,
  type Vec2,
  type Vec3,
} from './geometry';
import {
  buildTeachingRoomGuides,
  buildTeachingSceneObjects,
  type TeachingRoomGuide,
  type TeachingSceneObject,
} from './sceneIllustration';
import './sfm.css';

const stages = [
  {
    short: 'Observe',
    title: 'Observe the same scene from two viewpoints',
    text: 'Each panel is a simulated pinhole-camera image of one deterministic 3D scene. A pixel tells us a viewing direction; depth can slide anywhere along that ray.',
    note: 'The camera configuration and scene are synthetic ground truth. No model prediction is involved.',
  },
  {
    short: 'Match',
    title: 'Relate measurements of the same landmark',
    text: 'Classical SfM first connects observations that refer to the same physical point. Here the identities are predetermined so we can focus on the geometry that follows.',
    note: 'Marker and feature modes change how the known correspondences are presented. No detector, descriptor, or RANSAC is running.',
  },
  {
    short: 'Pose',
    title: 'Place the cameras in a common frame',
    text: 'Correspondences constrain epipolar geometry and relative camera pose. In a real pipeline these quantities are estimated; this controlled lesson uses the known synthetic poses.',
    note: 'Relative translation from monocular images is known only up to scale unless metric information is supplied.',
  },
  {
    short: 'Triangulate',
    title: 'Intersect two viewing rays to recover structure',
    text: 'For each correspondence, the workspace back-projects both measured pixels and computes the midpoint of the closest points on their viewing rays.',
    note: 'The filled points are computed two-view triangulation estimates. Crosses mark synthetic ground truth only for comparison.',
  },
  {
    short: 'Extend',
    title: 'Add a third view and extend the reconstruction',
    text: 'An incremental system associates a new image with existing landmarks, registers its camera, and adds newly supported points. Here C3 is a known teaching pose, not a PnP estimate.',
    note: 'P6 and P7 enter through the C2–C3 pair. C3 also adds a measurement for the five initial landmarks.',
  },
  {
    short: 'Refine',
    title: 'Measure reprojection error and refine the points',
    text: 'Bundle adjustment jointly changes cameras and landmarks to reduce image residuals. This demo performs a smaller real optimization: landmarks move while all camera poses stay fixed.',
    note: 'The before/after values are computed from the current observations. This is point-only reprojection refinement, not full bundle adjustment.',
  },
] as const;

const formatPoint = (point: Vec3) => `(${point.map((value) => value.toFixed(2)).join(', ')})`;

function worldPlot(point: Vec3): Vec2 {
  return [360 + point[0] * 62, 342 - (point[2] + 2.8) * 31 - point[1] * 10];
}

function rayEnd(camera: CameraModel, pixel: Vec2): Vec3 {
  const direction = pixelToWorldRay(camera, pixel);
  return [
    camera.center[0] + direction[0] * 11,
    camera.center[1] + direction[1] * 11,
    camera.center[2] + direction[2] * 11,
  ];
}

function projectedPoints(camera: CameraModel, points: readonly Vec3[]): string {
  return points.map((point) => projectPoint(camera, point).join(',')).join(' ');
}

function ImageObservationPanel({
  camera,
  landmarks,
  observations,
  selectedId,
  setSelectedId,
  stage,
  matchMode,
  estimate,
  locked,
  sceneObjects,
  roomGuides,
}: {
  camera: CameraModel;
  landmarks: readonly Landmark[];
  observations: readonly Observation[];
  selectedId: string;
  setSelectedId: (id: string) => void;
  stage: number;
  matchMode: 'markers' | 'features';
  estimate?: Vec3;
  locked: boolean;
  sceneObjects: readonly TeachingSceneObject[];
  roomGuides: readonly TeachingRoomGuide[];
}) {
  const panelObservations = observations.filter((observation) => observation.cameraId === camera.id);
  const reprojected = estimate ? projectPoint(camera, estimate) : undefined;
  return (
    <article className={`sfm-image-panel${locked ? ' is-locked' : ''}`} aria-label={`${camera.label} simulated image`}>
      <header><span>{camera.id}</span><strong>{camera.label}</strong><small>{locked ? 'introduced at Stage 5' : 'synthetic teaching view'}</small></header>
      <svg viewBox="0 0 480 300" role="img" aria-label={`${camera.label} teaching illustration with projected scene objects and landmarks`}>
        <defs>
          <linearGradient id={`room-${camera.id}`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#18233b" /><stop offset="1" stopColor="#0a101d" /></linearGradient>
        </defs>
        <rect width="480" height="300" fill={`url(#room-${camera.id})`} />
        <g className="sfm-view-guides" aria-hidden="true">
          {roomGuides.map((guide, index) => <polyline key={index} points={projectedPoints(camera, guide)} />)}
        </g>
        <g className="sfm-scene-objects">
          {sceneObjects.map((object) => {
            const label = projectPoint(camera, object.labelPosition);
            const labelX = label[0] + object.labelOffset[0];
            const labelY = label[1] + object.labelOffset[1];
            const labelWidth = object.label.length * 6.2 + 12;
            return (
              <g className={`sfm-scene-object object-${object.id}`} key={object.id}>
                <title>{object.label}; {object.landmarkId} marks its {landmarks.find((item) => item.id === object.landmarkId)?.label.toLowerCase()}</title>
                {object.polygons.map((polygon, index) => <polygon key={`fill-${index}`} points={projectedPoints(camera, polygon)} />)}
                {object.lines.map((line, index) => <polyline key={`line-${index}`} points={projectedPoints(camera, line)} />)}
                <g className="sfm-object-label" transform={`translate(${labelX} ${labelY})`}>
                  <rect x="0" y="-13" width={labelWidth} height="17" rx="4" />
                  <text x="6" y="0">{object.label}</text>
                </g>
              </g>
            );
          })}
        </g>
        {!locked && panelObservations.map((observation) => {
          const landmark = landmarks.find((item) => item.id === observation.landmarkId)!;
          const active = selectedId === landmark.id;
          const revealMatch = stage >= 1;
          return (
            <g
              key={`${camera.id}-${landmark.id}`}
              className="sfm-observation"
              role="button"
              tabIndex={0}
              aria-label={`Select ${landmark.id}, ${landmark.label}`}
              onClick={() => setSelectedId(landmark.id)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  setSelectedId(landmark.id);
                }
              }}
            >
              {matchMode === 'features' && revealMatch ? (
                <path d={`M${observation.pixel[0] - 7} ${observation.pixel[1]}h14M${observation.pixel[0]} ${observation.pixel[1] - 7}v14`} stroke={landmark.color} strokeWidth={active ? 3 : 2} />
              ) : (
                <circle cx={observation.pixel[0]} cy={observation.pixel[1]} r={active ? 7 : 5} fill={revealMatch ? landmark.color : '#b8c4d9'} />
              )}
              {active && <circle cx={observation.pixel[0]} cy={observation.pixel[1]} r="12" fill="none" stroke="#fff" strokeWidth="1.5" />}
              {revealMatch && <text x={observation.pixel[0] + 10} y={observation.pixel[1] - 9} fill={landmark.color}>{landmark.id}</text>}
            </g>
          );
        })}
        {!locked && stage >= 5 && reprojected && findObservation(observations, camera.id, selectedId) && (
          <g className="sfm-residual">
            <line
              x1={findObservation(observations, camera.id, selectedId)!.pixel[0]}
              y1={findObservation(observations, camera.id, selectedId)!.pixel[1]}
              x2={reprojected[0]}
              y2={reprojected[1]}
            />
            <circle cx={reprojected[0]} cy={reprojected[1]} r="6" />
          </g>
        )}
        <text x="16" y="286" className="sfm-image-label">SYNTHETIC TEACHING ILLUSTRATION · NOT A PHOTOGRAPH</text>
      </svg>
    </article>
  );
}

function GeometryPanel({
  cameras,
  landmarks,
  observations,
  selectedId,
  stage,
  estimates,
  refined,
}: {
  cameras: readonly CameraModel[];
  landmarks: readonly Landmark[];
  observations: readonly Observation[];
  selectedId: string;
  stage: number;
  estimates: ReadonlyMap<string, Vec3>;
  refined: ReadonlyMap<string, Vec3>;
}) {
  const activeCameraCount = stage >= 4 ? 3 : 2;
  const visibleCameras = cameras.slice(0, activeCameraCount);
  const selectedEstimate = stage >= 5 ? refined.get(selectedId) : estimates.get(selectedId);
  const reconstructedIds = stage < 3 ? [] : stage === 3 ? landmarks.slice(0, 5).map((item) => item.id) : landmarks.map((item) => item.id);
  return (
    <article className="sfm-geometry-panel">
      <header><strong>Shared world frame</strong><span>top-down teaching projection · x/z</span></header>
      <svg viewBox="0 0 720 390" role="img" aria-label="Synthetic cameras, viewing rays, and reconstructed landmarks in a common world frame">
        <defs>
          <pattern id="sfm-grid" width="31" height="31" patternUnits="userSpaceOnUse"><path d="M31 0H0v31" fill="none" stroke="#26334b" strokeWidth="1" /></pattern>
        </defs>
        <rect width="720" height="390" fill="#0a101c" />
        <rect x="16" y="16" width="688" height="350" rx="10" fill="url(#sfm-grid)" opacity=".75" />
        {visibleCameras.map((camera) => {
          const observation = findObservation(observations, camera.id, selectedId);
          if (!observation) return null;
          const start = worldPlot(camera.center);
          const end = selectedEstimate ? worldPlot(selectedEstimate) : worldPlot(rayEnd(camera, observation.pixel));
          return <line key={`ray-${camera.id}`} className="sfm-world-ray" x1={start[0]} y1={start[1]} x2={end[0]} y2={end[1]} />;
        })}
        {stage >= 3 && landmarks.filter((landmark) => reconstructedIds.includes(landmark.id)).map((landmark) => {
          const truth = worldPlot(landmark.position);
          const estimate = stage >= 5 ? refined.get(landmark.id) : estimates.get(landmark.id);
          if (!estimate) return null;
          const plotted = worldPlot(estimate);
          return (
            <g key={landmark.id} className={selectedId === landmark.id ? 'is-selected' : ''}>
              <path className="sfm-truth-mark" d={`M${truth[0] - 5} ${truth[1] - 5}l10 10m0-10-10 10`} />
              <line className="sfm-estimate-offset" x1={truth[0]} y1={truth[1]} x2={plotted[0]} y2={plotted[1]} />
              <circle className="sfm-estimate-point" cx={plotted[0]} cy={plotted[1]} r={selectedId === landmark.id ? 7 : 5} fill={landmark.color} />
              <text x={plotted[0] + 9} y={plotted[1] - 8} fill={landmark.color}>{landmark.id}</text>
            </g>
          );
        })}
        {visibleCameras.map((camera) => {
          const center = worldPlot(camera.center);
          const forward = camera.worldToCamera[2];
          const tip = worldPlot([camera.center[0] + forward[0] * 0.9, camera.center[1], camera.center[2] + forward[2] * 0.9]);
          return (
            <g key={camera.id} className="sfm-camera-glyph">
              <circle cx={center[0]} cy={center[1]} r="7" />
              <path d={`M${center[0]} ${center[1]}L${tip[0]} ${tip[1]}`} />
              <text x={center[0] + 12} y={center[1] + 5}>{camera.id}</text>
            </g>
          );
        })}
        {stage < 3 && <g className="sfm-depth-unknown"><path d="M272 76h176v128H272z" /><text x="360" y="133">DEPTH UNKNOWN</text><text x="360" y="153">each pixel defines a ray</text></g>}
        <g className="sfm-world-axis"><path d="M42 340h58M42 340v-58" /><text x="106" y="344">x</text><text x="37" y="275">z</text></g>
      </svg>
      <footer>
        <span><i className="ray-key" /> selected viewing ray</span>
        {stage >= 3 && <><span><i className="point-key" /> computed estimate</span><span><i className="truth-key" /> synthetic truth</span></>}
      </footer>
    </article>
  );
}

export function SfMWalkthrough() {
  const scene = useMemo(() => createSyntheticScene(), []);
  const sceneObjects = useMemo(() => buildTeachingSceneObjects(scene), [scene]);
  const roomGuides = useMemo(() => buildTeachingRoomGuides(), []);
  const [stage, setStage] = useState(0);
  const [selectedId, setSelectedId] = useState('P1');
  const [matchMode, setMatchMode] = useState<'markers' | 'features'>('markers');
  const [noise, setNoise] = useState(1.5);
  const observations = useMemo(() => generateObservations(scene, noise), [scene, noise]);

  const estimates = useMemo(() => {
    const result = new Map<string, Vec3>();
    scene.landmarks.forEach((landmark) => {
      const pair = landmark.observedBy.includes('C1') ? ['C1', 'C2'] : ['C2', 'C3'];
      const cameraA = scene.cameras.find((camera) => camera.id === pair[0])!;
      const cameraB = scene.cameras.find((camera) => camera.id === pair[1])!;
      const observationA = findObservation(observations, cameraA.id, landmark.id)!;
      const observationB = findObservation(observations, cameraB.id, landmark.id)!;
      result.set(landmark.id, triangulateTwoViews(cameraA, observationA.pixel, cameraB, observationB.pixel));
    });
    return result;
  }, [observations, scene]);

  const refinements = useMemo(() => {
    const result = new Map<string, ReturnType<typeof refinePointReprojection>>();
    scene.landmarks.forEach((landmark) => {
      const landmarkObservations = observations.filter((observation) => observation.landmarkId === landmark.id);
      result.set(landmark.id, refinePointReprojection(scene.cameras, landmarkObservations, estimates.get(landmark.id)!));
    });
    return result;
  }, [estimates, observations, scene]);

  const refined = useMemo(() => new Map([...refinements].map(([id, result]) => [id, result.point])), [refinements]);
  const selectedLandmark = scene.landmarks.find((landmark) => landmark.id === selectedId)!;
  const selectedEstimate = estimates.get(selectedId)!;
  const selectedRefinement = refinements.get(selectedId)!;
  const selectedObservationCount = observations.filter((observation) => observation.landmarkId === selectedId).length;
  const reconstructedCount = stage < 3 ? 0 : stage === 3 ? 5 : 7;

  const reset = () => {
    setStage(0);
    setSelectedId('P1');
    setMatchMode('markers');
    setNoise(1.5);
  };

  return (
    <div className="sfm-workspace">
      <div className="sfm-stage-tabs" role="tablist" aria-label="Structure from Motion walkthrough stages">
        {stages.map((item, index) => (
          <button
            key={item.short}
            role="tab"
            aria-label={`${index + 1}. ${item.short}`}
            aria-selected={stage === index}
            aria-controls="sfm-stage-panel"
            className={stage === index ? 'is-active' : ''}
            onClick={() => setStage(index)}
          >
            <span>{index + 1}</span>{item.short}
          </button>
        ))}
      </div>

      <div className="sfm-workspace-toolbar">
        <div className="sfm-mode-control" aria-label="Correspondence display">
          <span>Correspondences</span>
          <button className={matchMode === 'markers' ? 'is-active' : ''} onClick={() => setMatchMode('markers')} aria-pressed={matchMode === 'markers'}>Marker-based</button>
          <button className={matchMode === 'features' ? 'is-active' : ''} onClick={() => setMatchMode('features')} aria-pressed={matchMode === 'features'}>Feature-based</button>
        </div>
        <label className="sfm-noise-control">
          <span>Measurement noise <output>{noise.toFixed(1)} px</output></span>
          <input aria-label="Measurement noise in pixels" type="range" min="0" max="4" step="0.5" value={noise} onChange={(event) => setNoise(Number(event.target.value))} />
        </label>
        <button className="sfm-reset" onClick={reset}><RotateCcw size={15} aria-hidden="true" />Reset</button>
      </div>

      <section className="sfm-stage-copy" id="sfm-stage-panel" role="tabpanel">
        <div><p className="eyebrow">Stage {stage + 1} · {stages[stage].short}</p><h3>{stages[stage].title}</h3><p>{stages[stage].text}</p></div>
        <aside><strong>Integrity note</strong><p>{stages[stage].note}</p></aside>
      </section>

      <div className="sfm-image-grid">
        {scene.cameras.map((camera, index) => (
          <ImageObservationPanel
            key={camera.id}
            camera={camera}
            landmarks={scene.landmarks}
            observations={observations}
            selectedId={selectedId}
            setSelectedId={setSelectedId}
            stage={stage}
            matchMode={matchMode}
            estimate={stage >= 5 ? refined.get(selectedId) : undefined}
            locked={index === 2 && stage < 4}
            sceneObjects={sceneObjects}
            roomGuides={roomGuides}
          />
        ))}
      </div>

      <div className="sfm-view-legend" aria-label="Synthetic camera view legend">
        <div className="sfm-view-legend-items">
          <span><i className="object-key" />named scene object</span>
          <span><i className="landmark-key" />projected landmark</span>
          <span><i className="selected-key" />selected observation</span>
          <span><i className="guide-key" />camera-view background guide</span>
        </div>
        <p>The same synthetic 3D objects are projected through each known pinhole camera. These panels are teaching illustrations—not photographs and not VGGT-Ω predictions.</p>
      </div>

      <div className="sfm-analysis-grid">
        <GeometryPanel cameras={scene.cameras} landmarks={scene.landmarks} observations={observations} selectedId={selectedId} stage={stage} estimates={estimates} refined={refined} />
        <aside className="sfm-inspector">
          <p className="eyebrow">Selected landmark</p>
          <div className="sfm-landmark-picker" aria-label="Select a landmark">
            {scene.landmarks.map((landmark) => <button key={landmark.id} className={selectedId === landmark.id ? 'is-active' : ''} style={{ '--point-color': landmark.color } as React.CSSProperties} onClick={() => setSelectedId(landmark.id)}>{landmark.id}</button>)}
          </div>
          <h3>{selectedLandmark.id} · {selectedLandmark.label}</h3>
          <dl>
            <div><dt>Observations</dt><dd>{selectedObservationCount} views</dd></div>
            <div><dt>Reconstructed</dt><dd>{reconstructedCount} / 7 points</dd></div>
            <div><dt>Two-view estimate</dt><dd>{stage >= 3 ? formatPoint(selectedEstimate) : 'hidden'}</dd></div>
            <div><dt>Fixed-camera refinement</dt><dd>{stage >= 5 ? formatPoint(selectedRefinement.point) : 'Stage 6'}</dd></div>
          </dl>
          {stage >= 5 && (
            <div className="sfm-error-readout" aria-live="polite">
              <div><span>Before</span><strong>{selectedRefinement.beforeRmse.toFixed(3)} px</strong></div>
              <i aria-hidden="true" />
              <div><span>After</span><strong>{selectedRefinement.afterRmse.toFixed(3)} px</strong></div>
            </div>
          )}
          <details>
            <summary>Mathematical detail</summary>
            {stage === 0 && <p>Projection uses <code>p ~ K R(X − C)</code>, with camera-frame z positive in front of each camera.</p>}
            {stage === 1 && <p>The colors and IDs identify predetermined tracks: observations of one physical landmark across multiple images.</p>}
            {stage === 2 && <p>Known rotations and camera centers define a common synthetic world frame. A real SfM initializer would estimate relative pose from verified correspondences.</p>}
            {stage === 3 && <p>Each pixel is back-projected with <code>RᵀK⁻¹p</code>. The estimate is the midpoint of the closest points on the two rays.</p>}
            {stage === 4 && <p>The first pair supports P1–P5. The known C3 pose and its tracks allow C2–C3 triangulation of P6 and P7.</p>}
            {stage === 5 && <p><code>min Σᵢⱼ ‖pᵢⱼ − π(Kᵢ,Rᵢ,tᵢ,Xⱼ)‖²</code>. This demo optimizes only each <code>Xⱼ</code>; full BA would also update camera parameters.</p>}
          </details>
        </aside>
      </div>

      <div className="sfm-stage-navigation">
        <button onClick={() => setStage((current) => Math.max(0, current - 1))} disabled={stage === 0}>Previous stage</button>
        <span>{stage + 1} of {stages.length}</span>
        <button onClick={() => setStage((current) => Math.min(stages.length - 1, current + 1))} disabled={stage === stages.length - 1}>Next stage</button>
      </div>
    </div>
  );
}

