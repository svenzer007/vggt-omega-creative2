# VGGT-Ω Explorer

An educational website for **NYU Graduate Robot Perception — Creative Component 2**.

**From Images to 3D: Exploring Structure from Motion with VGGT-Ω** introduces the Structure-from-Motion problem, presents the main ideas behind VGGT-Ω, connects its camera and depth predictions to 3D geometry, and establishes the interface for a future reconstruction lab.

Version 1 is intentionally a foundation release. It includes complete educational layouts and polished visual scaffolds, but it does not run VGGT-Ω, upload images, estimate Structure from Motion, or render a real point cloud.

## Run locally

Node.js 22 or newer is recommended.

```bash
npm install
npm run dev
```

Vite prints the local address, normally `http://localhost:5173/`. The site uses hash routes, so each section can be refreshed and shared on static hosting.

## Checks

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run preview
```

## Sections and ownership

| Route | Section | Owner |
|---|---|---|
| `#/` | Home | Member 1 |
| `#/structure-from-motion` | Structure from Motion | Member 1 |
| `#/inside-vggt-omega` | Inside VGGT-Ω | Member 2 |
| `#/outputs` | Understanding the Outputs | Member 2 |
| `#/lab` | 3D Reconstruction Lab | Member 3 |
| `#/robotics` | Robotics Applications | Member 3 |

Each page is an independent component under `src/pages`. Shared navigation, footer, content primitives, and figures live under `src/components`; route and source metadata live under `src/data`.

## Version 1 capability boundary

- No model inference or backend
- No image upload or processing
- No classical SfM implementation
- No benchmark claims beyond verified research sources
- Three.js is used only on the Robotics page (lazy-loaded), for simulated showcases

## Robotics page

`#/robotics` opens with four full-width 3D showcases, each with a scripted play-through,
a scrubbable timeline and a toggle that compares a baseline with VGGT-Ω:

| Showcase | Robot | Shows |
|---|---|---|
| Grasping what depth cameras miss | Franka Emika Panda, RealSense D435i | Depth holes on glass and metal vs. reconstruction from wrist-camera RGB |
| Learning a task from a human video | Franka Emika Panda | Rigid SfM smearing a moving hand vs. 4D reconstruction, then a robot replay |
| Crossing a crowded concourse | Boston Dynamics Spot | A rigid map full of ghost obstacles vs. a motion-aware map and A* plan |
| Inspecting a spinning wind turbine | Skydio X2 | Hover with little parallax, a smeared rotor vs. per-frame blades |

Below them, twelve smaller interactive cards (filterable, expandable), the paper's LIBERO
results (Table 3) and the practical limits. Every scene is a simulation of what the
model's outputs would look like; the model never runs in the browser. Paper figures cite
their section; other numbers are marked illustrative.

- Code: `src/features/robotics/` (`stage/` play-through UI, `three/` 3D scenes, `gallery/` cards, `math/` kinematics, gait, planning and sampling with unit tests)
- Robot models: `public/models/` from [MuJoCo Menagerie](https://github.com/google-deepmind/mujoco_menagerie), licences in `public/models/licenses/`
- Rebuilding the models: `scripts/robot-models/README.md`

The lab is designed around genuine precomputed VGGT-Ω outputs as the first future functional baseline. Live inference remains optional.

## Research sources

- [Official CVPR 2026 paper](https://openaccess.thecvf.com/content/CVPR2026/html/Wang_VGGT-ohm_CVPR_2026_paper.html)
- [Official project page](https://vggt-omega.github.io/)
- [Official code](https://github.com/facebookresearch/vggt-omega)
- [arXiv entry](https://arxiv.org/abs/2605.15195)
