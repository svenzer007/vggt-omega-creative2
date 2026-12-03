import type { LucideIcon } from 'lucide-react';
import { Aperture, Boxes, Bot, Cuboid, House, ScanLine } from 'lucide-react';

export interface RouteMeta {
  path: string;
  label: string;
  shortLabel: string;
  title: string;
  description: string;
  icon: LucideIcon;
}

export const routes: readonly RouteMeta[] = [
  {
    path: '/',
    label: 'Home',
    shortLabel: 'Home',
    title: 'From Images to 3D · VGGT-Ω',
    description: 'An introduction to learning-based 3D reconstruction.',
    icon: House,
  },
  {
    path: '/structure-from-motion',
    label: 'Structure from Motion',
    shortLabel: 'SfM',
    title: 'Structure from Motion · VGGT-Ω Explorer',
    description: 'How classical pipelines recover cameras and structure.',
    icon: Aperture,
  },
  {
    path: '/inside-vggt-omega',
    label: 'Inside VGGT-Ω',
    shortLabel: 'Inside VGGT-Ω',
    title: 'Inside VGGT-Ω · VGGT-Ω Explorer',
    description: 'A guided view of the model and its information flow.',
    icon: Boxes,
  },
  {
    path: '/outputs',
    label: 'Understanding the Outputs',
    shortLabel: 'Outputs',
    title: 'Understanding the Outputs · VGGT-Ω Explorer',
    description: 'Connect cameras, depth, point maps, and confidence.',
    icon: ScanLine,
  },
  {
    path: '/lab',
    label: '3D Reconstruction Lab',
    shortLabel: '3D Lab',
    title: '3D Reconstruction Lab · VGGT-Ω Explorer',
    description: 'Real VGGT-Ω reconstructions of three rooms to orbit, filter, and replay.',
    icon: Cuboid,
  },
  {
    path: '/robotics',
    label: 'Robotics Applications',
    shortLabel: 'Robotics',
    title: 'Robotics Applications · VGGT-Ω Explorer',
    description: 'Interactive showcases of where VGGT-Ω could help robots.',
    icon: Bot,
  },
];

export function routeForPath(pathname: string): RouteMeta | undefined {
  return routes.find((route) => route.path === pathname);
}
