import { Vector3 } from 'three';
import { decodeDepth, type Camera, type SceneMeta } from './scene';

/**
 * Back-projects one pixel of a frame to a 3D point, exactly as the export script does:
 * X_cam = depth · K⁻¹ [u, v, 1] (OpenCV axes), then the camera-to-world pose.
 * `u`, `v` are fractions (0–1) across the image; `depthByte` comes from depth/NN.png.
 */
export function pickPoint(meta: SceneMeta, camera: Camera, frame: number, u: number, v: number, depthByte: number): { point: Vector3; depth: number } {
  const { width: W, height: H } = meta.input;
  const [fx, fy, cx, cy] = meta.frames[frame].K;
  const depth = decodeDepth(meta, depthByte);
  const px = u * W - 0.5;
  const py = v * H - 0.5;
  const x = ((px - cx) / fx) * depth;
  const y = ((py - cy) / fy) * depth;
  // OpenCV (x right, y down, z forward) → three.js camera axes (x right, y up, looking down −z).
  const point = new Vector3(x, -y, -depth).applyMatrix4(camera.matrix);
  return { point, depth };
}
