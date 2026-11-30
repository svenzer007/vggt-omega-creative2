# Real VGGT-Ω sample for the "Understanding the Outputs" page

Put the exported folder at `public/samples/vggt-omega/`. When `manifest.json` is there, the page
loads it automatically and the "PLACEHOLDER DATA" banner turns into "REAL VGGT-Ω OUTPUT".

Create it with `scripts/export_vggt_omega_sample.py` (3–6 images is ideal):

```
python scripts/export_vggt_omega_sample.py --checkpoint path/to/vggt_omega_1b_512.pt \
    --images a.jpg b.jpg c.jpg d.jpg --name "kitchen" --out public/samples/vggt-omega
```

## Format

```
public/samples/vggt-omega/
  manifest.json
  frame_00.jpg   depth_00.bin   conf_00.bin   points_00.bin (optional)
  frame_01.jpg   depth_01.bin   conf_01.bin   points_01.bin
  …
```

- `frame_XX.jpg`: the image **as the model saw it** (`predictions["images"]`, W×H), so pixels line up.
- `depth_XX.bin`: `predictions["depth"]`, float32 little-endian, W·H values, row-major.
- `conf_XX.bin`: `predictions["depth_conf"]`, float32, W·H values.
- `points_XX.bin` (optional): world points, float32, W·H·3. Used only for the consistency check.

`manifest.json`:

```json
{
  "name": "kitchen",
  "placeholder": false,
  "source": "VGGT-Ω output (vggt_omega_1b_512.pt), 4 frames at 512×336",
  "width": 512,
  "height": 336,
  "convention": "extrinsic = camera-from-world [R|t], OpenCV axes; world = frame 0",
  "frames": [
    {
      "label": "Frame 0 (reference)",
      "image": "frame_00.jpg", "depth": "depth_00.bin", "conf": "conf_00.bin", "points": "points_00.bin",
      "extrinsic": [[r00, r01, r02, t0], [r10, r11, r12, t1], [r20, r21, r22, t2]],
      "intrinsic": [[fx, 0, cx], [0, fy, cy], [0, 0, 1]],
      "pose_enc": [t0, t1, t2, q0, q1, q2, q3, fov_h, fov_w]
    }
  ]
}
```

`extrinsic` and `intrinsic` come straight from the official `encoding_to_camera(predictions["pose_enc"], image_hw)`.
`pose_enc` is the raw 9-number network output, in the code's order: translation, quaternion, FoV height, FoV width.
