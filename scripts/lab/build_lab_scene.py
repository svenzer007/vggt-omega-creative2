"""
Build one precomputed scene for the 3D Reconstruction Lab from a phone video.

    python scripts/lab/build_lab_scene.py --video "Place 1.MOV" --id place-1 \
        --title "Home office" --frames 40 --workdir /tmp/lab-place1

Steps
  1. Extract candidate frames (10 fps) with ffmpeg and score their sharpness.
  2. Split the clip into `--frames` equal time slots; keep the sharpest frame of each.
  3. Run VGGT-Ω (official code, checkpoint vggt_omega_1b_512.pt) on those frames.
  4. Turn depth + cameras into world points, rotate the scene so "up" is +Y
     (average camera up vector) and the walls follow the grid, then scale it.
  5. Write compact web assets to public/lab/<id>/:
       scene.json      cameras, frame times, stats, decoding info
       points.bin      12 bytes per point: int16 xyz (bbox-quantized), rgb, confidence
                       rank, frame index (+ depth-edge flag in the top bit), depth
       frames/NN.jpg   each frame as the model saw it
       depth/NN.png    8-bit log depth (scene-wide range), conf/NN.png confidence rank
       video.mp4       H.264 960 px copy with audio and all metadata (incl. GPS) removed
       poster.jpg

Requires a CUDA GPU, PyTorch, ffmpeg and the official repo installed
(pip install -e path/to/vggt-omega). Inference follows the official README.
"""
from __future__ import annotations

import argparse
import json
import math
import subprocess
import time
from pathlib import Path

import cv2
import numpy as np
import torch
from huggingface_hub import hf_hub_download
from PIL import Image

from vggt_omega.models import VGGTOmega
from vggt_omega.utils.load_fn import load_and_preprocess_images
from vggt_omega.utils.pose_enc import encoding_to_camera

CANDIDATE_FPS = 10


def run(cmd: list[str]) -> None:
    subprocess.run(cmd, check=True)


def extract_candidates(video: Path, out: Path) -> list[Path]:
    out.mkdir(parents=True, exist_ok=True)
    if not any(out.glob("*.jpg")):
        run(["ffmpeg", "-v", "error", "-y", "-i", str(video), "-an", "-vf", f"fps={CANDIDATE_FPS},scale=1280:-2", "-q:v", "3", str(out / "%04d.jpg")])
    return sorted(out.glob("*.jpg"))


def sharpness(path: Path) -> float:
    g = cv2.imread(str(path), cv2.IMREAD_GRAYSCALE)
    g = cv2.resize(g, (640, int(640 * g.shape[0] / g.shape[1])))
    return float(cv2.Laplacian(g, cv2.CV_64F).var())


def pick_frames(candidates: list[Path], n: int) -> list[tuple[float, Path, float]]:
    """Sharpest candidate in each of n equal time slots: (time, path, sharpness)."""
    times = [(i + 0.5) / CANDIDATE_FPS for i in range(len(candidates))]
    scores = [sharpness(p) for p in candidates]
    duration = len(candidates) / CANDIDATE_FPS
    picked = []
    for k in range(n):
        lo, hi = duration * k / n, duration * (k + 1) / n
        idx = [i for i, t in enumerate(times) if lo <= t < hi] or [min(range(len(times)), key=lambda i: abs(times[i] - (lo + hi) / 2))]
        best = max(idx, key=lambda i: scores[i])
        picked.append((times[best], candidates[best], scores[best]))
    return picked


def squeeze(x: torch.Tensor, n: int) -> np.ndarray:
    a = x.detach().float().cpu().numpy()
    while a.ndim > 1 and a.shape[0] == 1 and a.shape[0] != n:
        a = a[0]
    if a.ndim == 4 and a.shape[-1] == 1:
        a = a[..., 0]
    if a.ndim == 4 and a.shape[1] == 1:
        a = a[:, 0]
    return a


def depth_edges(depth: np.ndarray, rtol: float = 0.03) -> np.ndarray:
    """Pixels on depth discontinuities ("flying pixels"), as in the official demo."""
    k = np.ones((3, 3), np.uint8)
    dmax = cv2.dilate(depth, k)
    dmin = cv2.erode(depth, k)
    return (dmax - dmin) / np.maximum(depth, 1e-6) > rtol


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--video", required=True, type=Path)
    ap.add_argument("--id", required=True)
    ap.add_argument("--title", required=True)
    ap.add_argument("--subtitle", default="")
    ap.add_argument("--frames", type=int, default=32)
    ap.add_argument("--mode", choices=["balanced", "max_size"], default="balanced")
    ap.add_argument("--max-points", type=int, default=900_000)
    ap.add_argument("--checkpoint", default=None, help="defaults to facebook/VGGT-Omega vggt_omega_1b_512.pt from the HF cache")
    ap.add_argument("--workdir", required=True, type=Path)
    ap.add_argument("--out", type=Path, default=None)
    ap.add_argument("--seed", type=int, default=0)
    args = ap.parse_args()
    out = args.out or Path("public/lab") / args.id
    (out / "frames").mkdir(parents=True, exist_ok=True)
    (out / "depth").mkdir(exist_ok=True)
    (out / "conf").mkdir(exist_ok=True)
    rng = np.random.default_rng(args.seed)

    # 1–2. Frames
    candidates = extract_candidates(args.video, args.workdir / "cand")
    duration = len(candidates) / CANDIDATE_FPS
    picked = pick_frames(candidates, args.frames)
    n = len(picked)
    print(f"{args.id}: {len(candidates)} candidates over {duration:.1f}s → {n} frames")

    # 3. Inference
    ckpt = args.checkpoint or hf_hub_download("facebook/VGGT-Omega", "vggt_omega_1b_512.pt")
    model = VGGTOmega().eval()
    model.load_state_dict(torch.load(ckpt, map_location="cpu"))
    model = model.to("cuda")
    images = load_and_preprocess_images([str(p) for _, p, _ in picked], mode=args.mode, image_resolution=512).to("cuda")
    torch.cuda.reset_peak_memory_stats()
    torch.cuda.synchronize()
    t0 = time.perf_counter()
    with torch.inference_mode():
        pred = model(images)
    torch.cuda.synchronize()
    seconds = time.perf_counter() - t0
    peak_gb = torch.cuda.max_memory_allocated() / 1e9
    E, K = encoding_to_camera(pred["pose_enc"], pred["images"].shape[-2:])
    imgs = squeeze(pred["images"], n)
    if imgs.shape[1] == 3:
        imgs = imgs.transpose(0, 2, 3, 1)
    depth = squeeze(pred["depth"], n)
    conf = squeeze(pred["depth_conf"], n)
    E = squeeze(E, n)
    K = squeeze(K, n)
    H, W = depth.shape[1:]
    print(f"  inference {seconds:.1f}s, peak {peak_gb:.2f} GB, {W}×{H}")
    del model, pred
    torch.cuda.empty_cache()

    # 4. World points (OpenCV world = camera 0) and an upright display frame.
    R = E[:, :, :3]
    t = E[:, :, 3]
    centers = -np.einsum("nji,nj->ni", R, t)               # C = −Rᵀt
    up = -R[:, 1, :].mean(0)                               # camera y points down in OpenCV
    up /= np.linalg.norm(up)
    fwd0 = R[0, 2, :] - up * (R[0, 2, :] @ up)              # first camera's view, made horizontal
    fwd0 /= np.linalg.norm(fwd0)
    # Display axes (three.js): +Y up, camera 0 looks along −Z.
    ax_y = up
    ax_z = -fwd0
    ax_x = np.cross(ax_y, ax_z)
    B = np.stack([ax_x, ax_y, ax_z])                        # rows: world → display rotation

    u, v = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32))
    edges = np.stack([depth_edges(depth[i]) for i in range(n)])
    valid = np.isfinite(depth) & (depth > 0)
    # Confidence → scene-wide percentile rank (0–255), so a slider can say "keep the top X %".
    conf_valid = conf[valid]
    order = np.sort(conf_valid)
    conf_rank = np.zeros_like(conf, dtype=np.float32)
    conf_rank[valid] = np.searchsorted(order, conf[valid]) / max(1, len(order) - 1)
    logd = np.log(np.where(valid, depth, np.nan))
    d_lo, d_hi = np.nanpercentile(logd, 1), np.nanpercentile(logd, 99)

    per_frame = args.max_points // n
    pts, cols, cranks, fids, eflags, dbytes = [], [], [], [], [], []
    for i in range(n):
        idx = np.flatnonzero(valid[i].ravel())
        if len(idx) > per_frame:
            idx = rng.choice(idx, per_frame, replace=False)
        d = depth[i].ravel()[idx]
        x = (u.ravel()[idx] - K[i, 0, 2]) / K[i, 0, 0] * d
        y = (v.ravel()[idx] - K[i, 1, 2]) / K[i, 1, 1] * d
        Xc = np.stack([x, y, d], 1)
        Xw = (Xc - t[i]) @ R[i]                             # Rᵀ(Xc − t), row-vector form
        pts.append(Xw)
        cols.append((np.clip(imgs[i].reshape(-1, 3)[idx], 0, 1) * 255).astype(np.uint8))
        cranks.append(conf_rank[i].ravel()[idx])
        fids.append(np.full(len(idx), i, np.uint8))
        eflags.append(edges[i].ravel()[idx])
        dbytes.append(np.clip((np.log(d) - d_lo) / (d_hi - d_lo), 0, 1))
    P = np.concatenate(pts)
    # Center on the confident part of the scene and scale its 90th-percentile radius to 4 units.
    conf_all = np.concatenate(cranks)
    core = P[conf_all > 0.5]
    center = np.median(core, 0)
    # Turn the scene about "up" so the room's walls line up with the grid: try every yaw in
    # [0°, 90°) and keep the one where wall-height points pile up into the sharpest
    # histogram peaks along X and Z (walls become thin lines when axis-aligned).
    plan = (core - center) @ B.T
    mid_band = (plan[:, 1] > np.percentile(plan[:, 1], 25)) & (plan[:, 1] < np.percentile(plan[:, 1], 75))
    xz = plan[mid_band][:, [0, 2]]
    xz = xz[rng.choice(len(xz), min(len(xz), 80_000), replace=False)]
    extent = np.percentile(np.abs(xz), 98) * 2
    best, yaw = -1.0, 0.0
    for deg in np.arange(0, 90, 0.5):
        a = math.radians(deg)
        x = xz[:, 0] * math.cos(a) + xz[:, 1] * math.sin(a)
        z = -xz[:, 0] * math.sin(a) + xz[:, 1] * math.cos(a)
        score = sum(float((np.histogram(v, bins=240, range=(-extent, extent))[0] ** 2).sum()) for v in (x, z))
        if score > best:
            best, yaw = score, a
    c, s = math.cos(yaw), math.sin(yaw)
    turn = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
    B = turn @ B
    Pd = (P - center) @ B.T
    radius = np.percentile(np.linalg.norm((core - center) @ B.T, axis=1), 90)
    scale = 4.0 / radius
    Pd *= scale
    lo, hi = np.percentile(Pd, 0.2, 0), np.percentile(Pd, 99.8, 0)
    keep = np.all((Pd >= lo) & (Pd <= hi), 1)               # drop extreme outliers from the box
    Pd = Pd[keep]
    bmin, bmax = Pd.min(0), Pd.max(0)
    mid, half = (bmin + bmax) / 2, np.maximum((bmax - bmin) / 2, 1e-6)

    # 5. points.bin (interleaved, little-endian, 12 bytes per point)
    count = len(Pd)
    buf = np.zeros(count, dtype=[("p", "<i2", 3), ("c", "u1", 3), ("conf", "u1"), ("f", "u1"), ("d", "u1")])
    buf["p"] = np.round((Pd - mid) / half * 32767).astype(np.int16)
    buf["c"] = np.concatenate(cols)[keep]
    buf["conf"] = np.round(conf_all[keep] * 255).astype(np.uint8)
    buf["f"] = np.concatenate(fids)[keep] | (np.concatenate(eflags)[keep].astype(np.uint8) << 7)
    buf["d"] = np.round(np.concatenate(dbytes)[keep] * 255).astype(np.uint8)
    # Shuffle, so drawing only the first k points is an even subsample (the density slider).
    buf = buf[rng.permutation(count)]
    buf.tofile(out / "points.bin")

    frames = []
    flip = np.diag([1.0, -1.0, -1.0])                       # OpenCV camera axes → three.js camera axes
    for i, (ts, _, sharp) in enumerate(picked):
        Image.fromarray((np.clip(imgs[i], 0, 1) * 255).astype(np.uint8)).save(out / "frames" / f"{i:02d}.jpg", quality=86)
        dq = np.where(valid[i], np.clip((np.log(np.where(valid[i], depth[i], 1)) - d_lo) / (d_hi - d_lo), 0, 1), 0)
        Image.fromarray((dq * 255).astype(np.uint8)).resize((W // 2, H // 2), Image.BILINEAR).save(out / "depth" / f"{i:02d}.png", optimize=True)
        Image.fromarray((conf_rank[i] * 255).astype(np.uint8)).resize((W // 2, H // 2), Image.BILINEAR).save(out / "conf" / f"{i:02d}.png", optimize=True)
        Rd = B @ R[i].T @ flip                               # camera axes in display space
        Cd = (B @ (centers[i] - center)) * scale
        c2w = np.eye(4)
        c2w[:3, :3] = Rd
        c2w[:3, 3] = Cd
        fx, fy, cx, cy = K[i, 0, 0], K[i, 1, 1], K[i, 0, 2], K[i, 1, 2]
        frames.append({
            "t": round(float(ts), 3),
            "image": f"frames/{i:02d}.jpg",
            "depth": f"depth/{i:02d}.png",
            "conf": f"conf/{i:02d}.png",
            "c2w": [round(float(x), 6) for x in c2w.T.ravel()],  # column-major, three.js Matrix4.fromArray
            "fovY": round(math.degrees(2 * math.atan(H / (2 * fy))), 3),
            "fovX": round(math.degrees(2 * math.atan(W / (2 * fx))), 3),
            "K": [round(float(fx), 3), round(float(fy), 3), round(float(cx), 3), round(float(cy), 3)],
            "sharpness": round(sharp, 1),
            "meanConf": round(float(conf_rank[i][valid[i]].mean()), 3),
        })

    run(["ffmpeg", "-v", "error", "-y", "-i", str(args.video), "-an", "-map_metadata", "-1", "-map_chapters", "-1",
         "-vf", "scale=960:-2,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", "26", "-g", "15",
         "-movflags", "+faststart", str(out / "video.mp4")])
    run(["ffmpeg", "-v", "error", "-y", "-ss", "1", "-i", str(out / "video.mp4"), "-frames:v", "1", "-vf", "scale=640:-2", "-q:v", "4", str(out / "poster.jpg")])

    scene = {
        "id": args.id,
        "title": args.title,
        "subtitle": args.subtitle,
        "duration": round(duration, 3),
        "video": "video.mp4",
        "poster": "poster.jpg",
        "model": "VGGT-Ω 1B-512 (vggt_omega_1b_512.pt)",
        "input": {"width": int(W), "height": int(H), "frames": n, "mode": args.mode, "sampling": "sharpest frame per equal time slot"},
        "runtime": {"seconds": round(seconds, 2), "peakMemoryGB": round(peak_gb, 2), "gpu": torch.cuda.get_device_name(0)},
        "points": {"file": "points.bin", "count": int(count), "stride": 12, "mid": [round(float(x), 6) for x in mid], "half": [round(float(x), 6) for x in half]},
        "depthLog": [round(float(d_lo), 5), round(float(d_hi), 5)],
        "scale": round(float(scale), 6),
        "convention": "Display space: +Y up (mean camera up), room walls turned onto the X/Z axes, centered and scaled; c2w uses three.js camera axes (looks along −Z).",
        "frames": frames,
    }
    (out / "scene.json").write_text(json.dumps(scene, indent=1))
    size = sum(f.stat().st_size for f in out.rglob("*") if f.is_file()) / 1e6
    print(f"  wrote {count:,} points, {n} frames, {size:.1f} MB → {out}")


if __name__ == "__main__":
    main()
