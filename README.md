# VGGT-Ω Explorer

An educational website for **NYU Robot Perception**.

**From Images to 3D: Exploring Structure from Motion with VGGT-Ω** introduces the Structure-from-Motion problem, presents the main ideas behind VGGT-Ω, connects its camera and depth predictions to 3D geometry, lets visitors inspect real VGGT-Ω reconstructions of three rooms, and explores where the model could help robots.

The site is fully static: VGGT-Ω never runs in the browser or on a server. The lab shows outputs computed offline, and everything interactive (3D views, filters, the SfM walkthrough's triangulation) runs on the visitor's machine.

## Run locally

Node.js 22 or newer is recommended.

```bash
npm install
npm run dev
```

Vite prints the local address, normally `http://localhost:5173/`. The site uses hash routes, so each section can be refreshed and shared on static hosting.

The production build is configured for the repository path `/vggt-omega-creative2/`.
After `npm run build`, preview it at the URL printed by `npm run preview` (normally
`http://localhost:4173/vggt-omega-creative2/`).

## Checks

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run preview
```

## GitHub Pages deployment

The production site is expected at:

**https://svenzer007.github.io/vggt-omega-creative2/**

Deployment is defined in `.github/workflows/deploy.yml`. Every push to `main`—or a
manual run from the Actions tab—uses Node.js 22, installs the locked dependencies with
`npm ci`, runs the project checks, builds the Vite application, uploads `dist/`, and
deploys it with GitHub's official Pages actions.

One-time repository setup:

1. Open **Settings → Pages** in the GitHub repository.
2. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Push the deployment workflow and application changes to `main`.
4. Follow the **Deploy website to GitHub Pages** run in the Actions tab.
5. Open the deployment URL above after the workflow succeeds.

`vite.config.ts` uses `/vggt-omega-creative2/` as its base path. `HashRouter` keeps all
six routes compatible with static hosting, while runtime audio, model, reconstruction,
depth, confidence, point-cloud, video, and scene-metadata paths are built from
`import.meta.env.BASE_URL`. The downloadable lab build script is imported through Vite,
so it is emitted into the production assets directory as well.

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

## Capability boundary

- No model inference or backend: the lab shows outputs precomputed offline
- No image or video upload or processing
- The SfM walkthrough computes triangulation and point refinement on a synthetic scene; it does not implement feature detection, RANSAC, PnP or full bundle adjustment
- No benchmark claims beyond verified research sources
- Three.js (through React Three Fiber) renders the 3D views on Understanding the Outputs, the 3D Lab and Robotics; each loads only when needed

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
- Robot models: `public/models/` from [MuJoCo Menagerie](https://github.com/google-deepmind/mujoco_menagerie), licenses in `public/models/licenses/`
- Rebuilding the models: `scripts/robot-models/README.md`

## 3D Reconstruction Lab

`#/lab` shows real VGGT-Ω outputs for three phone videos (iPhone, 0.5× lens, 26–31 s each,
filmed at head height): a home office, a bedroom and a robotics lab. Each was reconstructed
offline from 40 frames with the official 1B-512 checkpoint.

- **Explore in 3D**: orbit, zoom and pan the point cloud; color it by photo, depth,
  confidence or time; filter by confidence, depth range, frame range and height (ceiling
  cut); hide depth-edge points; change point size and density; show cameras, photos on
  their image planes, the camera path and a floor grid; look through any frame's
  estimated camera with the photo blended over the 3D view.
- **Video ⇄ 3D**: the input video plays beside the reconstruction. The 3D side can chase
  the estimated camera (with the video on its moving frustum), look through it, or orbit
  freely; "Build up" adds each frame's points as the video reaches it.
- **Frame inspector**: each frame's input, predicted depth and confidence; hover to read
  values, click to place that pixel in 3D.

Assets live in `public/lab/<scene>/` (about 16–18 MB per scene, 50 MB in total):
`scene.json` (cameras, intrinsics, frame times, decoding info), `points.bin` (~0.89 M
points, 12 bytes each), `frames/`, `depth/`, `conf/` (one image per frame), `video.mp4`
(960 px H.264, audio and all metadata, including GPS, removed) and `poster.jpg`. The
original `.MOV` files and the model weights are not in the repository (the checkpoint is
gated under the FAIR Noncommercial Research License).

The page offers the build script as a download (a static file, no backend). Rebuilding a
scene needs a CUDA GPU with 8 GB or more, ffmpeg, PyTorch, the [official code](https://github.com/facebookresearch/vggt-omega) installed
with `pip install -e`, and Hugging Face access to the gated checkpoint:

```bash
python scripts/lab/build_lab_scene.py --video "Place 1.MOV" --id place-1 --title "Home office" --frames 40 --workdir /tmp/lab-place1
```

- Code: `src/features/lab/` (`data/` loading, timeline and picking with unit tests, `viewer/` the three.js canvas, `panels/` the frame inspector)

## Research sources

- [Official CVPR 2026 paper](https://openaccess.thecvf.com/content/CVPR2026/html/Wang_VGGT-ohm_CVPR_2026_paper.html)
- [Official project page](https://vggt-omega.github.io/)
- [Official code](https://github.com/facebookresearch/vggt-omega)
- [arXiv entry](https://arxiv.org/abs/2605.15195)
