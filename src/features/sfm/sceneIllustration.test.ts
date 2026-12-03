import { describe, expect, it } from 'vitest';
import { createSyntheticScene, projectPoint, type Vec3 } from './geometry';
import { buildTeachingRoomGuides, buildTeachingSceneObjects } from './sceneIllustration';

function samePoint(a: Vec3, b: Vec3): boolean {
  return a.every((value, index) => value === b[index]);
}

describe('synthetic camera-view illustration', () => {
  it('anchors every named object to its corresponding landmark', () => {
    const scene = createSyntheticScene();
    const objects = buildTeachingSceneObjects(scene);
    expect(objects.map((object) => [object.landmarkId, object.label])).toEqual([
      ['P1', 'Window'],
      ['P2', 'Shelf'],
      ['P3', 'Lamp'],
      ['P4', 'Table'],
      ['P5', 'Poster'],
      ['P6', 'Plant'],
      ['P7', 'Chair'],
    ]);

    objects.forEach((object) => {
      const landmark = scene.landmarks.find((candidate) => candidate.id === object.landmarkId)!;
      expect(object.landmarkPosition).toEqual(landmark.position);
      const drawnPoints = [...object.polygons.flat(), ...object.lines.flat()];
      expect(drawnPoints.some((point) => samePoint(point, landmark.position))).toBe(true);
    });
  });

  it('projects one shared object model through both initial cameras', () => {
    const scene = createSyntheticScene();
    const objects = buildTeachingSceneObjects(scene);
    const [cameraA, cameraB] = scene.cameras;

    objects.forEach((object) => {
      const inA = projectPoint(cameraA, object.landmarkPosition);
      const inB = projectPoint(cameraB, object.landmarkPosition);
      expect(inA).not.toEqual(inB);
      for (const [u, v] of [inA, inB]) {
        expect(u).toBeGreaterThan(-20);
        expect(u).toBeLessThan(scene.width + 20);
        expect(v).toBeGreaterThan(-20);
        expect(v).toBeLessThan(scene.height + 20);
      }
    });
  });

  it('provides projected room guides independently from scene objects', () => {
    const guides = buildTeachingRoomGuides();
    expect(guides.length).toBeGreaterThan(4);
    expect(guides.every((guide) => guide.length >= 2)).toBe(true);
  });
});
