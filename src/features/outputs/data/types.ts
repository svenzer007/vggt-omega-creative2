import type { Intrinsics, Mat3, Vec3 } from '../geometry';

/**
 * One VGGT-Ω output frame, decoded in the browser.
 * Camera convention (from the official code, vggt_omega/utils/pose_enc.py):
 *   extrinsic = [R | t] is camera-from-world in OpenCV coordinates (x right, y down, z forward),
 *   so X_cam = R · X_world + t, and the world frame is the first (reference) camera.
 */
export interface SampleFrame {
  index: number;
  label: string;
  rgb: Uint8ClampedArray; // RGBA, width × height × 4
  depth: Float32Array; // width × height, NaN or ≤ 0 = invalid
  conf: Float32Array; // width × height, model's depth_conf (scale is model-specific)
  points?: Float32Array; // optional width × height × 3 world points exported by the model's own code
  R: Mat3;
  t: Vec3;
  K: Intrinsics;
  poseEnc?: number[]; // the raw 9 numbers, in the code's order: t (3), quaternion (4), fov_h, fov_w
}

export interface Sample {
  name: string;
  placeholder: boolean;
  source: string;
  width: number;
  height: number;
  frames: SampleFrame[];
  /** Sorted confidence values across all frames, used to turn a value into a percentile. */
  confSorted: Float32Array;
  depthRange: [number, number];
}

/* -------- manifest.json written by scripts/export_vggt_omega_sample.py -------- */
export interface ManifestFrame {
  image: string;
  depth: string;
  conf: string;
  points?: string;
  extrinsic: number[][]; // 3 × 4, camera-from-world
  intrinsic: number[][]; // 3 × 3
  pose_enc?: number[];
  label?: string;
}

export interface Manifest {
  name: string;
  placeholder?: boolean;
  source?: string;
  width: number;
  height: number;
  convention?: string;
  frames: ManifestFrame[];
}
