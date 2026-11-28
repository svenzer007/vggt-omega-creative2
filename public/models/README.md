# Robot models

The robot models used by the Robotics page come from
[MuJoCo Menagerie](https://github.com/google-deepmind/mujoco_menagerie)
(commit `79a68d43c43bf2a2b281495be4c0fe7759506db2`) by Google DeepMind.
Each model keeps its original license, copied into `licenses/`.

| File | Source model | License |
|---|---|---|
| `panda.glb` | `franka_emika_panda` (Franka Emika Panda) | Apache-2.0 |
| `spot.glb` | `boston_dynamics_spot` (Boston Dynamics Spot) | BSD-3-Clause, © 2021 Clearpath Robotics Inc. |
| `x2.glb` | `skydio_x2` (Skydio X2) | Apache-2.0 |
| `d435i.glb` | `realsense_d435i` (Intel RealSense D435i) | Apache-2.0 |

## Modifications

The MJCF files were compiled with MuJoCo and only their visual meshes were exported
to glTF. Each MuJoCo body became a named node so joints can be animated in the browser.
Meshes were decimated (to about 20% of the original faces for the Panda and Spot),
quantized and compressed with `EXT_meshopt_compression`. Coordinates stay MuJoCo
Z-up; the page rotates them into three.js Y-up.
