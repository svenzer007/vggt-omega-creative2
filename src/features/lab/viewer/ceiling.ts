import type { LoadedScene } from '../data/scene';

/** Height of the ceiling cut: a fraction of the way from the floor to the top of the room. */
export function ceilingY(scene: LoadedScene, fraction: number): number {
  return scene.floorY + (scene.topY - scene.floorY) * fraction;
}
