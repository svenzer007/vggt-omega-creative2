import { createPortal, useFrame } from '@react-three/fiber';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import type { Group } from 'three';
import { useStage } from './context';
import { Z_UP, posePanda, poseSpot, type PandaFrame, type SpotFrame } from './rig';
import { useRobotModel } from './useRobotModel';

interface PandaProps {
  pose: (t: number) => PandaFrame;
  position?: [number, number, number];
  yaw?: number;
  /** Objects attached to the hand (e.g. a wrist camera), in hand coordinates (z-up). */
  hand?: ReactNode;
}

/** A Franka Panda from MuJoCo Menagerie, posed every frame from the showcase clock. */
export function Panda({ pose, position = [0, 0, 0], yaw = 0, hand }: PandaProps) {
  const { clock } = useStage();
  const model = useRobotModel('panda');
  useLayoutEffect(() => posePanda(model, pose(clock.t)), [model, pose, clock]);
  useFrame(() => posePanda(model, pose(clock.t)));
  const handNode = model.nodes.get('hand');
  return (
    <group position={position} rotation={[0, yaw, 0]}>
      <group rotation={Z_UP}>
        <primitive object={model.root} />
      </group>
      {handNode && hand ? createPortal(hand, handNode) : null}
    </group>
  );
}

/** Boston Dynamics Spot, placed (three.js yaw about +y; 0 faces +x) and posed every frame. */
export function Spot({ pose, children }: { pose: (t: number) => SpotFrame; children?: ReactNode }) {
  const { clock } = useStage();
  const model = useRobotModel('spot');
  const group = useRef<Group>(null);
  const apply = (t: number) => {
    const f = pose(t);
    poseSpot(model, f);
    if (group.current) {
      group.current.position.copy(f.position);
      group.current.rotation.set(0, f.yaw, 0);
    }
  };
  useLayoutEffect(() => apply(clock.t));
  useFrame(() => apply(clock.t));
  return (
    <group ref={group}>
      <group rotation={Z_UP}>
        <primitive object={model.root} />
      </group>
      {children}
    </group>
  );
}
