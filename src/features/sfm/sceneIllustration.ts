import type { SyntheticScene, Vec2, Vec3 } from './geometry';

export interface TeachingSceneObject {
  id: string;
  label: string;
  landmarkId: string;
  landmarkPosition: Vec3;
  labelPosition: Vec3;
  labelOffset: Vec2;
  polygons: readonly (readonly Vec3[])[];
  lines: readonly (readonly Vec3[])[];
}

export type TeachingRoomGuide = readonly Vec3[];

function landmark(scene: SyntheticScene, id: string): Vec3 {
  const match = scene.landmarks.find((candidate) => candidate.id === id);
  if (!match) throw new Error(`Missing teaching-scene landmark ${id}.`);
  return match.position;
}

export function buildTeachingSceneObjects(scene: SyntheticScene): readonly TeachingSceneObject[] {
  const p1 = landmark(scene, 'P1');
  const p2 = landmark(scene, 'P2');
  const p3 = landmark(scene, 'P3');
  const p4 = landmark(scene, 'P4');
  const p5 = landmark(scene, 'P5');
  const p6 = landmark(scene, 'P6');
  const p7 = landmark(scene, 'P7');

  return [
    {
      id: 'window', label: 'Window', landmarkId: 'P1', landmarkPosition: p1,
      labelPosition: [p1[0] + .53, p1[1] - .38, p1[2]], labelOffset: [-22, 4],
      polygons: [[p1, [p1[0] + 1.06, p1[1], p1[2]], [p1[0] + 1.06, p1[1] - .76, p1[2]], [p1[0], p1[1] - .76, p1[2]]]],
      lines: [
        [[p1[0] + .53, p1[1], p1[2]], [p1[0] + .53, p1[1] - .76, p1[2]]],
        [[p1[0], p1[1] - .38, p1[2]], [p1[0] + 1.06, p1[1] - .38, p1[2]]],
      ],
    },
    {
      id: 'shelf', label: 'Shelf', landmarkId: 'P2', landmarkPosition: p2,
      labelPosition: [p2[0], p2[1] - .08, p2[2]], labelOffset: [-18, -10],
      polygons: [[[-1.45, p2[1], p2[2]], p2, [.25, p2[1], p2[2]], [.25, p2[1] - .13, p2[2]], [-1.45, p2[1] - .13, p2[2]]]],
      lines: [
        [[-1.28, -.23, p2[2]], [-1.28, -.92, p2[2]]],
        [[.08, -.23, p2[2]], [.08, -.92, p2[2]]],
      ],
    },
    {
      id: 'lamp', label: 'Lamp', landmarkId: 'P3', landmarkPosition: p3,
      labelPosition: [p3[0] + .05, p3[1] - .32, p3[2]], labelOffset: [8, -28],
      polygons: [[[p3[0], p3[1], p3[2]], [p3[0] - .38, p3[1] - .48, p3[2]], [p3[0] + .38, p3[1] - .48, p3[2]]]],
      lines: [
        [[p3[0], p3[1] - .48, p3[2]], [p3[0], -.58, p3[2]]],
        [[p3[0] - .3, -.58, p3[2]], [p3[0] + .3, -.58, p3[2]]],
      ],
    },
    {
      id: 'table', label: 'Table', landmarkId: 'P4', landmarkPosition: p4,
      labelPosition: [p4[0] - .62, p4[1], p4[2] + .45], labelOffset: [-18, -8],
      polygons: [[[p4[0] - 1.45, p4[1], p4[2]], p4, [p4[0] + .1, p4[1], p4[2] + 1.05], [p4[0] - 1.35, p4[1], p4[2] + 1.05]]],
      lines: [
        [[p4[0] - 1.45, p4[1], p4[2]], [p4[0] - 1.45, -1.08, p4[2]]],
        [p4, [p4[0], -1.08, p4[2]]],
        [[p4[0] + .1, p4[1], p4[2] + 1.05], [p4[0] + .1, -1.08, p4[2] + 1.05]],
      ],
    },
    {
      id: 'poster', label: 'Poster', landmarkId: 'P5', landmarkPosition: p5,
      labelPosition: [p5[0] - .44, p5[1] + .38, p5[2]], labelOffset: [-20, 4],
      polygons: [[[p5[0] - .88, p5[1] + .76, p5[2]], [p5[0], p5[1] + .76, p5[2]], p5, [p5[0] - .88, p5[1], p5[2]]]],
      lines: [[
        [p5[0] - .72, p5[1] + .18, p5[2]], [p5[0] - .5, p5[1] + .42, p5[2]], [p5[0] - .28, p5[1] + .22, p5[2]],
      ]],
    },
    {
      id: 'plant', label: 'Plant', landmarkId: 'P6', landmarkPosition: p6,
      labelPosition: [p6[0] + .24, p6[1] - .18, p6[2]], labelOffset: [-16, -9],
      polygons: [[[-1.68, -.68, p6[2]], [-1.18, -.68, p6[2]], [-1.25, -1.05, p6[2]], [-1.61, -1.05, p6[2]]]],
      lines: [
        [[-1.43, -.68, p6[2]], [-1.43, .08, p6[2]]],
        [[-1.43, -.12, p6[2]], p6],
        [[-1.43, -.32, p6[2]], [-1.08, -.1, p6[2]]],
      ],
    },
    {
      id: 'chair', label: 'Chair', landmarkId: 'P7', landmarkPosition: p7,
      labelPosition: [p7[0] - .24, p7[1] + .12, p7[2] + .22], labelOffset: [3, -9],
      polygons: [[[p7[0] - .62, p7[1], p7[2]], p7, [p7[0] + .08, p7[1], p7[2] + .58], [p7[0] - .54, p7[1], p7[2] + .58]]],
      lines: [
        [p7, [p7[0], .22, p7[2]], [p7[0] - .55, .22, p7[2]], [p7[0] - .55, p7[1], p7[2]]],
        [[p7[0] - .52, p7[1], p7[2] + .52], [p7[0] - .52, -1.08, p7[2] + .52]],
        [[p7[0] + .02, p7[1], p7[2] + .52], [p7[0] + .02, -1.08, p7[2] + .52]],
      ],
    },
  ];
}

export function buildTeachingRoomGuides(): readonly TeachingRoomGuide[] {
  const guides: TeachingRoomGuide[] = [
    [[-2.45, -1.1, 3.7], [2.45, -1.1, 3.7], [2.45, -1.1, 6.85], [-2.45, -1.1, 6.85], [-2.45, -1.1, 3.7]],
    [[-2.45, -1.1, 6.85], [-2.45, 1.75, 6.85], [2.45, 1.75, 6.85], [2.45, -1.1, 6.85]],
  ];
  [-1.5, -.5, .5, 1.5].forEach((x) => guides.push([[x, -1.1, 3.7], [x, -1.1, 6.85]]));
  [4.5, 5.3, 6.1].forEach((z) => guides.push([[-2.45, -1.1, z], [2.45, -1.1, z]]));
  return guides;
}
