export type Vec2 = readonly [number, number];
export type Vec3 = readonly [number, number, number];
export type Mat3 = readonly [Vec3, Vec3, Vec3];

export interface CameraModel {
  id: string;
  label: string;
  center: Vec3;
  worldToCamera: Mat3;
  fx: number;
  fy: number;
  cx: number;
  cy: number;
}

export interface Landmark {
  id: string;
  label: string;
  position: Vec3;
  color: string;
  observedBy: readonly string[];
}

export interface Observation {
  cameraId: string;
  landmarkId: string;
  truth: Vec2;
  pixel: Vec2;
}

export interface SyntheticScene {
  width: number;
  height: number;
  cameras: readonly CameraModel[];
  landmarks: readonly Landmark[];
}

const add3 = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale3 = (v: Vec3, scale: number): Vec3 => [v[0] * scale, v[1] * scale, v[2] * scale];
const dot3 = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm3 = (v: Vec3) => Math.sqrt(dot3(v, v));
const normalize3 = (v: Vec3): Vec3 => {
  const length = norm3(v);
  if (length < 1e-12) throw new Error('Cannot normalize a zero-length vector.');
  return scale3(v, 1 / length);
};

function makeCamera(id: string, label: string, center: Vec3, target: Vec3): CameraModel {
  const forward = normalize3(sub3(target, center));
  const right = normalize3(cross3([0, 1, 0], forward));
  const up = normalize3(cross3(forward, right));
  // Rows map world axes into camera coordinates. Camera x points right,
  // camera y points down on the image plane, and camera z points forward.
  const worldToCamera: Mat3 = [right, scale3(up, -1), forward];
  return { id, label, center, worldToCamera, fx: 360, fy: 360, cx: 240, cy: 150 };
}

export function createSyntheticScene(): SyntheticScene {
  const target: Vec3 = [0, 0.15, 4.8];
  return {
    width: 480,
    height: 300,
    cameras: [
      makeCamera('C1', 'View 1', [-1.8, 0.55, -2.5], target),
      makeCamera('C2', 'View 2', [1.75, 0.45, -2.25], target),
      makeCamera('C3', 'View 3', [0.15, 1.6, -3.05], target),
    ],
    landmarks: [
      { id: 'P1', label: 'Window corner', position: [-1.35, 0.9, 4.25], color: '#83d8ff', observedBy: ['C1', 'C2', 'C3'] },
      { id: 'P2', label: 'Shelf edge', position: [-0.65, -0.15, 5.15], color: '#9f8cff', observedBy: ['C1', 'C2', 'C3'] },
      { id: 'P3', label: 'Lamp tip', position: [0.05, 1.2, 5.75], color: '#ff8270', observedBy: ['C1', 'C2', 'C3'] },
      { id: 'P4', label: 'Table corner', position: [0.8, -0.45, 4.65], color: '#67e2bd', observedBy: ['C1', 'C2', 'C3'] },
      { id: 'P5', label: 'Poster corner', position: [1.35, 0.65, 6.1], color: '#ffc46b', observedBy: ['C1', 'C2', 'C3'] },
      { id: 'P6', label: 'Plant leaf', position: [-1.7, -0.2, 6.45], color: '#ee7dff', observedBy: ['C2', 'C3'] },
      { id: 'P7', label: 'Chair joint', position: [1.65, -0.65, 5.55], color: '#77a8ff', observedBy: ['C2', 'C3'] },
    ],
  };
}

export function worldPointToCamera(camera: CameraModel, point: Vec3): Vec3 {
  const offset = sub3(point, camera.center);
  return [
    dot3(camera.worldToCamera[0], offset),
    dot3(camera.worldToCamera[1], offset),
    dot3(camera.worldToCamera[2], offset),
  ];
}

export function projectPoint(camera: CameraModel, point: Vec3): Vec2 {
  const [x, y, z] = worldPointToCamera(camera, point);
  if (z <= 1e-9) throw new Error('Point projects behind the camera.');
  return [camera.fx * x / z + camera.cx, camera.fy * y / z + camera.cy];
}

function transposeMultiply(matrix: Mat3, vector: Vec3): Vec3 {
  return [
    matrix[0][0] * vector[0] + matrix[1][0] * vector[1] + matrix[2][0] * vector[2],
    matrix[0][1] * vector[0] + matrix[1][1] * vector[1] + matrix[2][1] * vector[2],
    matrix[0][2] * vector[0] + matrix[1][2] * vector[1] + matrix[2][2] * vector[2],
  ];
}

export function pixelToWorldRay(camera: CameraModel, pixel: Vec2): Vec3 {
  const cameraRay = normalize3([
    (pixel[0] - camera.cx) / camera.fx,
    (pixel[1] - camera.cy) / camera.fy,
    1,
  ]);
  return normalize3(transposeMultiply(camera.worldToCamera, cameraRay));
}

export function triangulateTwoViews(
  cameraA: CameraModel,
  pixelA: Vec2,
  cameraB: CameraModel,
  pixelB: Vec2,
): Vec3 {
  const d1 = pixelToWorldRay(cameraA, pixelA);
  const d2 = pixelToWorldRay(cameraB, pixelB);
  const w0 = sub3(cameraA.center, cameraB.center);
  const a = dot3(d1, d1);
  const b = dot3(d1, d2);
  const c = dot3(d2, d2);
  const d = dot3(d1, w0);
  const e = dot3(d2, w0);
  const denominator = a * c - b * b;
  if (Math.abs(denominator) < 1e-9) throw new Error('Viewing rays have insufficient parallax for stable triangulation.');
  const alongA = (b * e - c * d) / denominator;
  const alongB = (a * e - b * d) / denominator;
  const pointA = add3(cameraA.center, scale3(d1, alongA));
  const pointB = add3(cameraB.center, scale3(d2, alongB));
  return scale3(add3(pointA, pointB), 0.5);
}

function deterministicOffset(cameraIndex: number, landmarkIndex: number, amplitude: number): Vec2 {
  if (amplitude === 0) return [0, 0];
  const seed = (cameraIndex + 1) * 12.9898 + (landmarkIndex + 1) * 78.233;
  return [amplitude * 0.82 * Math.sin(seed), amplitude * 0.82 * Math.cos(seed * 1.37)];
}

export function generateObservations(scene: SyntheticScene, noisePixels = 0): readonly Observation[] {
  return scene.landmarks.flatMap((landmark, landmarkIndex) => scene.cameras.flatMap((camera, cameraIndex) => {
    if (!landmark.observedBy.includes(camera.id)) return [];
    const truth = projectPoint(camera, landmark.position);
    const offset = deterministicOffset(cameraIndex, landmarkIndex, noisePixels);
    return [{
      cameraId: camera.id,
      landmarkId: landmark.id,
      truth,
      pixel: [truth[0] + offset[0], truth[1] + offset[1]] as Vec2,
    }];
  }));
}

export function findObservation(
  observations: readonly Observation[],
  cameraId: string,
  landmarkId: string,
): Observation | undefined {
  return observations.find((observation) => observation.cameraId === cameraId && observation.landmarkId === landmarkId);
}

export function reprojectionDistance(camera: CameraModel, point: Vec3, observed: Vec2): number {
  const projected = projectPoint(camera, point);
  return Math.hypot(projected[0] - observed[0], projected[1] - observed[1]);
}

function solveThreeByThree(matrix: number[][], vector: number[]): Vec3 {
  const augmented = matrix.map((row, index) => [...row, vector[index]]);
  for (let column = 0; column < 3; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < 3; row += 1) {
      if (Math.abs(augmented[row][column]) > Math.abs(augmented[pivot][column])) pivot = row;
    }
    [augmented[column], augmented[pivot]] = [augmented[pivot], augmented[column]];
    const pivotValue = augmented[column][column];
    if (Math.abs(pivotValue) < 1e-12) throw new Error('Point refinement is numerically singular.');
    for (let item = column; item < 4; item += 1) augmented[column][item] /= pivotValue;
    for (let row = 0; row < 3; row += 1) {
      if (row === column) continue;
      const factor = augmented[row][column];
      for (let item = column; item < 4; item += 1) augmented[row][item] -= factor * augmented[column][item];
    }
  }
  return [augmented[0][3], augmented[1][3], augmented[2][3]];
}

function rmsError(cameras: readonly CameraModel[], observations: readonly Observation[], point: Vec3): number {
  const squared = observations.map((observation) => {
    const camera = cameras.find((candidate) => candidate.id === observation.cameraId);
    if (!camera) throw new Error(`Unknown camera ${observation.cameraId}.`);
    const error = reprojectionDistance(camera, point, observation.pixel);
    return error * error;
  });
  return Math.sqrt(squared.reduce((sum, value) => sum + value, 0) / Math.max(squared.length, 1));
}

export interface PointRefinementResult {
  point: Vec3;
  beforeRmse: number;
  afterRmse: number;
  iterations: number;
}

export function refinePointReprojection(
  cameras: readonly CameraModel[],
  observations: readonly Observation[],
  initialPoint: Vec3,
  maxIterations = 10,
): PointRefinementResult {
  if (observations.length < 2) throw new Error('At least two observations are required for point refinement.');
  let point: Vec3 = [...initialPoint];
  const beforeRmse = rmsError(cameras, observations, point);
  let completedIterations = 0;

  for (let iteration = 0; iteration < maxIterations; iteration += 1) {
    const jtj = Array.from({ length: 3 }, () => [0, 0, 0]);
    const jtr = [0, 0, 0];
    for (const observation of observations) {
      const camera = cameras.find((candidate) => candidate.id === observation.cameraId);
      if (!camera) throw new Error(`Unknown camera ${observation.cameraId}.`);
      const [x, y, z] = worldPointToCamera(camera, point);
      const projected = [camera.fx * x / z + camera.cx, camera.fy * y / z + camera.cy] as Vec2;
      const residual = [projected[0] - observation.pixel[0], projected[1] - observation.pixel[1]];
      const cameraJacobians: readonly Vec3[] = [
        [camera.fx / z, 0, -camera.fx * x / (z * z)],
        [0, camera.fy / z, -camera.fy * y / (z * z)],
      ];
      cameraJacobians.forEach((cameraJacobian, row) => {
        const worldJacobian: Vec3 = [
          dot3(cameraJacobian, [camera.worldToCamera[0][0], camera.worldToCamera[1][0], camera.worldToCamera[2][0]]),
          dot3(cameraJacobian, [camera.worldToCamera[0][1], camera.worldToCamera[1][1], camera.worldToCamera[2][1]]),
          dot3(cameraJacobian, [camera.worldToCamera[0][2], camera.worldToCamera[1][2], camera.worldToCamera[2][2]]),
        ];
        for (let a = 0; a < 3; a += 1) {
          jtr[a] += worldJacobian[a] * residual[row];
          for (let b = 0; b < 3; b += 1) jtj[a][b] += worldJacobian[a] * worldJacobian[b];
        }
      });
    }
    // A tiny diagonal term stabilizes near-degenerate configurations without
    // changing the optimum at this teaching-scale scene.
    for (let diagonal = 0; diagonal < 3; diagonal += 1) jtj[diagonal][diagonal] += 1e-8;
    const delta = solveThreeByThree(jtj, jtr.map((value) => -value));
    point = add3(point, delta);
    completedIterations = iteration + 1;
    if (norm3(delta) < 1e-9) break;
  }

  return { point, beforeRmse, afterRmse: rmsError(cameras, observations, point), iterations: completedIterations };
}

export function distance3(a: Vec3, b: Vec3): number {
  return norm3(sub3(a, b));
}

