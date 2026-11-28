"""Convert a MuJoCo MJCF model's visual geometry into a GLB that keeps the body tree.

Each MuJoCo body becomes a glTF node (named like the body) with its local pose, and
each visual mesh geom becomes a child node. Joint metadata is written next to the GLB
as JSON so the web app can rotate body nodes about their joint axes.
Coordinates stay MuJoCo Z-up; the app rotates the whole model into Y-up.
"""
import io
import json
import sys

import mujoco
import numpy as np
import trimesh
from PIL import Image

MESH = int(mujoco.mjtGeom.mjGEOM_MESH)


def quat_to_mat(q):
    w, x, y, z = q
    return np.array([
        [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
        [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
        [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
    ])


def pose(pos, quat):
    T = np.eye(4)
    T[:3, :3] = quat_to_mat(quat)
    T[:3, 3] = pos
    return T


def mesh_arrays(m, mid):
    va, vn = m.mesh_vertadr[mid], m.mesh_vertnum[mid]
    fa, fn = m.mesh_faceadr[mid], m.mesh_facenum[mid]
    verts = m.mesh_vert[va:va + vn]
    faces = m.mesh_face[fa:fa + fn]
    na = m.mesh_normaladr[mid]
    normals = m.mesh_normal[na:na + m.mesh_normalnum[mid]]
    fnorm = m.mesh_facenormal[fa:fa + fn]
    ta = m.mesh_texcoordadr[mid]
    corner_pos = verts[faces.reshape(-1)]
    corner_nrm = normals[fnorm.reshape(-1)]
    cols = [corner_pos, corner_nrm]
    uv = None
    if ta >= 0:
        tex = m.mesh_texcoord[ta:ta + m.mesh_texcoordnum[mid]]
        ftex = m.mesh_facetexcoord[fa:fa + fn]
        uv = tex[ftex.reshape(-1)]
        cols.append(uv)
    key = np.round(np.hstack(cols), 6)
    uniq, inverse = np.unique(key, axis=0, return_inverse=True)
    inverse = inverse.reshape(-1)
    pos = uniq[:, :3]
    nrm = uniq[:, 3:6]
    nrm /= np.linalg.norm(nrm, axis=1, keepdims=True) + 1e-12
    tri = inverse.reshape(-1, 3)
    out_uv = uniq[:, 6:8] if uv is not None else None
    return pos, nrm, tri, out_uv


def material_for(m, g, cache):
    matid = m.geom_matid[g]
    rgba = m.mat_rgba[matid] if matid >= 0 else m.geom_rgba[g]
    texid = -1
    if matid >= 0:
        texid = int(m.mat_texid[matid][int(mujoco.mjtTextureRole.mjTEXROLE_RGB)])
    key = (tuple(np.round(rgba, 4)), texid)
    if key in cache:
        return cache[key]
    image = None
    if texid >= 0:
        w, h, c = m.tex_width[texid], m.tex_height[texid], m.tex_nchannel[texid]
        adr = m.tex_adr[texid]
        data = m.tex_data[adr:adr + w * h * c].reshape(h, w, c)
        image = Image.fromarray(np.ascontiguousarray(data), 'RGBA' if c == 4 else 'RGB')
    spec = float(m.mat_specular[matid]) if matid >= 0 else 0.5
    shin = float(m.mat_shininess[matid]) if matid >= 0 else 0.5
    mat = trimesh.visual.material.PBRMaterial(
        name=f"mat{len(cache)}",
        baseColorFactor=[int(round(v * 255)) for v in rgba],
        metallicFactor=0.15 + 0.3 * spec,
        roughnessFactor=float(np.clip(0.85 - 0.6 * shin, 0.2, 0.9)),
        baseColorTexture=image,
    )
    cache[key] = mat
    return mat


def convert(xml_path, out_glb, out_json, keep=1.0, min_faces=60, skip_bodies=()):
    m = mujoco.MjModel.from_xml_path(xml_path)
    scene = trimesh.Scene()
    base = scene.graph.base_frame
    cache = {}
    for b in range(1, m.nbody):
        name = m.body(b).name or f"body{b}"
        if name in skip_bodies:
            continue
        parent = m.body_parentid[b]
        parent_name = base if parent == 0 else (m.body(parent).name or f"body{parent}")
        scene.graph.update(frame_from=parent_name, frame_to=name, matrix=pose(m.body_pos[b], m.body_quat[b]))
    for g in range(m.ngeom):
        if m.geom_type[g] != MESH or m.geom_group[g] != 2:
            continue
        b = m.geom_bodyid[g]
        body = m.body(b).name or f"body{b}"
        if body in skip_bodies:
            continue
        rgba = m.mat_rgba[m.geom_matid[g]] if m.geom_matid[g] >= 0 else m.geom_rgba[g]
        if rgba[3] < 0.01:
            continue
        pos, nrm, tri, uv = mesh_arrays(m, m.geom_dataid[g])
        matid = m.geom_matid[g]
        if matid < 0 or int(m.mat_texid[matid][int(mujoco.mjtTextureRole.mjTEXROLE_RGB)]) < 0:
            uv = None  # UVs without a texture only add seams
        if uv is None and keep < 1 and len(tri) > min_faces:
            # Weld by position only so seams don't block edge collapse, decimate,
            # then split normals again at creases sharper than 32 degrees.
            welded = trimesh.Trimesh(vertices=pos, faces=tri, process=True)
            target = max(min_faces, int(len(welded.faces) * keep))
            welded = welded.simplify_quadric_decimation(face_count=target)
            mesh = trimesh.graph.smooth_shade(welded, angle=np.radians(32))
        else:
            mesh = trimesh.Trimesh(vertices=pos, faces=tri, vertex_normals=nrm, process=False)
        mesh.visual = trimesh.visual.TextureVisuals(uv=uv, material=material_for(m, g, cache))
        gname = f"{body}_g{g}"
        scene.add_geometry(mesh, node_name=gname, geom_name=gname, parent_node_name=body,
                           transform=pose(m.geom_pos[g], m.geom_quat[g]))
    scene.export(out_glb)
    joints = []
    for j in range(m.njnt):
        joints.append({
            "name": m.joint(j).name,
            "type": int(m.jnt_type[j]),
            "body": m.body(m.jnt_bodyid[j]).name,
            "axis": [round(float(v), 6) for v in m.jnt_axis[j]],
            "range": [round(float(v), 6) for v in m.jnt_range[j]],
        })
    with open(out_json, "w") as f:
        json.dump({"joints": joints}, f, indent=1)
    print(out_glb, "geoms:", len(scene.geometry), "faces:", sum(len(x.faces) for x in scene.geometry.values()))


if __name__ == "__main__":
    convert(sys.argv[1], sys.argv[2], sys.argv[3], keep=float(sys.argv[4]), skip_bodies=tuple(sys.argv[5:]))
