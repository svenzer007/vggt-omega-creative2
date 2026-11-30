"""
Export one VGGT-Ω reconstruction into the format the "Understanding the Outputs" page reads.

Usage (on a machine with a GPU and the official repo installed):
    python scripts/export_vggt_omega_sample.py \
        --checkpoint path/to/vggt_omega_1b_512.pt \
        --images img0.jpg img1.jpg img2.jpg img3.jpg \
        --name "kitchen" \
        --out public/samples/vggt-omega

Keep it to 3–6 images so the website stays fast (≈1 MB per frame).
The first image becomes the reference frame (world coordinates = camera 0).

Output folder:
    manifest.json
    frame_00.jpg …   the images exactly as the model saw them (predictions["images"])
    depth_00.bin …   float32 little-endian, H*W values (row-major)
    conf_00.bin  …   float32 little-endian, H*W values (predictions["depth_conf"])
    points_00.bin …  float32 little-endian, H*W*3 world points, used for the consistency check

Inference follows the official README (github.com/facebookresearch/vggt-omega).
"""
import argparse
import json
import os

import numpy as np
import torch
from PIL import Image

from vggt_omega.models import VGGTOmega
from vggt_omega.utils.load_fn import load_and_preprocess_images
from vggt_omega.utils.pose_enc import encoding_to_camera


def squeeze_frames(x: torch.Tensor, n: int) -> np.ndarray:
    """Drop the batch dim and any trailing singleton channel: returns (n, ...)."""
    a = x.detach().float().cpu().numpy()
    while a.ndim > 1 and a.shape[0] == 1 and a.shape[0] != n:
        a = a[0]
    if a.shape[0] != n:
        raise ValueError(f"expected {n} frames, got shape {a.shape}")
    if a.ndim == 4 and a.shape[-1] == 1:  # (n, H, W, 1)
        a = a[..., 0]
    if a.ndim == 4 and a.shape[1] == 1:  # (n, 1, H, W)
        a = a[:, 0]
    return a


def unproject(depth: np.ndarray, K: np.ndarray, E: np.ndarray) -> np.ndarray:
    """World points from depth. E = [R | t] is camera-from-world, so X_world = Rᵀ(X_cam − t).
    Pixel (u, v) uses integer column/row indices, matching the website."""
    H, W = depth.shape
    u, v = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32))
    x = (u - K[0, 2]) / K[0, 0]
    y = (v - K[1, 2]) / K[1, 1]
    Xc = np.stack([x * depth, y * depth, depth], axis=-1)  # (H, W, 3)
    R, t = E[:, :3], E[:, 3]
    return ((Xc - t) @ R).astype(np.float32)  # row-vector form of Rᵀ(Xc − t)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--checkpoint", required=True)
    ap.add_argument("--images", nargs="+", required=True)
    ap.add_argument("--name", default="VGGT-Ω sample")
    ap.add_argument("--out", default="public/samples/vggt-omega")
    ap.add_argument("--resolution", type=int, default=512)
    args = ap.parse_args()

    device = "cuda" if torch.cuda.is_available() else "cpu"
    model = VGGTOmega().to(device).eval()
    model.load_state_dict(torch.load(args.checkpoint, map_location="cpu"))
    images = load_and_preprocess_images(args.images, image_resolution=args.resolution).to(device)

    with torch.inference_mode():
        predictions = model(images)

    extrinsics, intrinsics = encoding_to_camera(predictions["pose_enc"], predictions["images"].shape[-2:])
    n = len(args.images)

    imgs = squeeze_frames(predictions["images"], n)          # (n, 3, H, W) in [0, 1]
    depth = squeeze_frames(predictions["depth"], n)          # (n, H, W)
    conf = squeeze_frames(predictions["depth_conf"], n)      # (n, H, W)
    E = squeeze_frames(extrinsics, n)                        # (n, 3, 4)
    K = squeeze_frames(intrinsics, n)                        # (n, 3, 3)
    pose = squeeze_frames(predictions["pose_enc"], n)        # (n, 9): t(3), quat(4), fov_h, fov_w
    H, W = depth.shape[1:]

    os.makedirs(args.out, exist_ok=True)
    frames = []
    for i in range(n):
        rgb = imgs[i]
        if rgb.shape[0] == 3:
            rgb = rgb.transpose(1, 2, 0)
        Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8)).save(os.path.join(args.out, f"frame_{i:02d}.jpg"), quality=92)
        depth[i].astype("<f4").tofile(os.path.join(args.out, f"depth_{i:02d}.bin"))
        conf[i].astype("<f4").tofile(os.path.join(args.out, f"conf_{i:02d}.bin"))
        unproject(depth[i], K[i], E[i]).astype("<f4").tofile(os.path.join(args.out, f"points_{i:02d}.bin"))
        frames.append({
            "label": "Frame 0 (reference)" if i == 0 else f"Frame {i}",
            "image": f"frame_{i:02d}.jpg",
            "depth": f"depth_{i:02d}.bin",
            "conf": f"conf_{i:02d}.bin",
            "points": f"points_{i:02d}.bin",
            "extrinsic": E[i].tolist(),
            "intrinsic": K[i].tolist(),
            "pose_enc": pose[i].tolist(),
        })

    manifest = {
        "name": args.name,
        "placeholder": False,
        "source": f"VGGT-Ω output ({os.path.basename(args.checkpoint)}), {n} frames at {W}×{H}",
        "width": int(W),
        "height": int(H),
        "convention": "extrinsic = camera-from-world [R|t], OpenCV axes; world = frame 0",
        "frames": frames,
    }
    with open(os.path.join(args.out, "manifest.json"), "w") as f:
        json.dump(manifest, f, indent=2)
    print(f"Wrote {n} frames ({W}×{H}) to {args.out}")


if __name__ == "__main__":
    main()
