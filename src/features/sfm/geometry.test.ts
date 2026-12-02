import { describe, expect, it } from 'vitest';
import {
  createSyntheticScene,
  distance3,
  findObservation,
  generateObservations,
  pixelToWorldRay,
  projectPoint,
  refinePointReprojection,
  triangulateTwoViews,
  worldPointToCamera,
} from './geometry';

describe('synthetic SfM geometry', () => {
  it('generates the same deterministic scene and observations every time', () => {
    expect(createSyntheticScene()).toEqual(createSyntheticScene());
    const scene = createSyntheticScene();
    expect(generateObservations(scene, 2)).toEqual(generateObservations(scene, 2));
  });

  it('uses positive camera z in front and a downward image y axis', () => {
    const scene = createSyntheticScene();
    const camera = scene.cameras[0];
    const target = scene.landmarks[0].position;
    expect(worldPointToCamera(camera, target)[2]).toBeGreaterThan(0);
    const centerPixel = projectPoint(camera, [
      camera.center[0] + camera.worldToCamera[2][0] * 5,
      camera.center[1] + camera.worldToCamera[2][1] * 5,
      camera.center[2] + camera.worldToCamera[2][2] * 5,
    ]);
    expect(centerPixel[0]).toBeCloseTo(camera.cx, 8);
    expect(centerPixel[1]).toBeCloseTo(camera.cy, 8);
  });

  it('back-projects a projected pixel onto the original world ray', () => {
    const scene = createSyntheticScene();
    const camera = scene.cameras[1];
    const point = scene.landmarks[2].position;
    const ray = pixelToWorldRay(camera, projectPoint(camera, point));
    const offset = [point[0] - camera.center[0], point[1] - camera.center[1], point[2] - camera.center[2]];
    const length = Math.hypot(...offset);
    const alignment = (ray[0] * offset[0] + ray[1] * offset[1] + ray[2] * offset[2]) / length;
    expect(alignment).toBeCloseTo(1, 10);
  });

  it('triangulates every noise-free landmark to numerical tolerance', () => {
    const scene = createSyntheticScene();
    const observations = generateObservations(scene, 0);
    scene.landmarks.forEach((landmark) => {
      const [cameraAId, cameraBId] = landmark.observedBy;
      const cameraA = scene.cameras.find((camera) => camera.id === cameraAId)!;
      const cameraB = scene.cameras.find((camera) => camera.id === cameraBId)!;
      const estimate = triangulateTwoViews(
        cameraA,
        findObservation(observations, cameraA.id, landmark.id)!.pixel,
        cameraB,
        findObservation(observations, cameraB.id, landmark.id)!.pixel,
      );
      expect(distance3(estimate, landmark.position)).toBeLessThan(1e-9);
      expect(projectPoint(cameraA, estimate)[0]).toBeCloseTo(findObservation(observations, cameraA.id, landmark.id)!.pixel[0], 8);
      expect(projectPoint(cameraA, estimate)[1]).toBeCloseTo(findObservation(observations, cameraA.id, landmark.id)!.pixel[1], 8);
    });
  });

  it('reduces noisy multi-view reprojection error with fixed-camera point refinement', () => {
    const scene = createSyntheticScene();
    const observations = generateObservations(scene, 3);
    const landmark = scene.landmarks[0];
    const cameraA = scene.cameras[0];
    const cameraB = scene.cameras[1];
    const initial = triangulateTwoViews(
      cameraA,
      findObservation(observations, cameraA.id, landmark.id)!.pixel,
      cameraB,
      findObservation(observations, cameraB.id, landmark.id)!.pixel,
    );
    const result = refinePointReprojection(
      scene.cameras,
      observations.filter((observation) => observation.landmarkId === landmark.id),
      initial,
    );
    expect(result.afterRmse).toBeLessThan(result.beforeRmse);
    expect(result.iterations).toBeGreaterThan(0);
  });
});

