# Rebuilding the robot models

`public/models/*.glb` were produced from [MuJoCo Menagerie](https://github.com/google-deepmind/mujoco_menagerie)
with `mjcf_to_glb.py` and [glTF-Transform](https://gltf-transform.dev/).

```bash
python -m venv .venv && .venv/bin/pip install mujoco trimesh numpy pillow scipy networkx fast_simplification
git clone --depth 1 --filter=blob:none --sparse https://github.com/google-deepmind/mujoco_menagerie.git
cd mujoco_menagerie && git sparse-checkout set franka_emika_panda boston_dynamics_spot skydio_x2 realsense_d435i && cd ..

# arguments: model.xml out.glb out-joints.json keep-ratio
.venv/bin/python mjcf_to_glb.py mujoco_menagerie/franka_emika_panda/panda.xml panda.glb panda.json 0.22
.venv/bin/python mjcf_to_glb.py mujoco_menagerie/boston_dynamics_spot/spot.xml spot.glb spot.json 0.2
.venv/bin/python mjcf_to_glb.py mujoco_menagerie/skydio_x2/x2.xml x2.glb x2.json 1
.venv/bin/python mjcf_to_glb.py mujoco_menagerie/realsense_d435i/d435i.xml d435i.glb d435i.json 0.012

# Compress (repeat for each model; x2 uses `webp` instead of `quantize`)
npx @gltf-transform/cli prune panda.glb a.glb --keep-leaves true
npx @gltf-transform/cli quantize a.glb b.glb
npx @gltf-transform/cli meshopt b.glb ../../public/models/panda.glb --level medium
```

The joint JSON files are not shipped; the joint axes and limits the page needs are
copied into `src/features/robotics/math/panda.ts` and `spot.ts`.
