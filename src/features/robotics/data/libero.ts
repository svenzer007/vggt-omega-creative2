/** LIBERO success rates (%) from Table 3 of the VGGT-Ω paper (arXiv:2605.15195). */
export interface LiberoRow {
  name: string;
  spatial: number;
  object: number;
  goal: number;
  long: number;
  average: number;
  highlight?: boolean;
}

export const LIBERO: readonly LiberoRow[] = [
  { name: 'Diffusion Policy', spatial: 78.3, object: 92.5, goal: 68.3, long: 50.5, average: 72.4 },
  { name: 'TraceVLA', spatial: 84.6, object: 85.2, goal: 75.1, long: 54.1, average: 74.8 },
  { name: 'Octo', spatial: 78.9, object: 85.7, goal: 84.6, long: 51.1, average: 75.1 },
  { name: 'OpenVLA', spatial: 84.7, object: 88.4, goal: 79.2, long: 53.7, average: 76.5 },
  { name: 'Dita', spatial: 84.2, object: 96.3, goal: 85.4, long: 63.8, average: 82.4 },
  { name: 'CoT-VLA', spatial: 87.5, object: 91.6, goal: 87.6, long: 69.0, average: 83.9 },
  { name: 'π0-FAST', spatial: 96.4, object: 96.8, goal: 88.6, long: 60.2, average: 85.5 },
  { name: 'π0', spatial: 96.8, object: 98.8, goal: 95.8, long: 85.2, average: 94.2 },
  { name: 'UniVLA', spatial: 96.5, object: 96.8, goal: 95.6, long: 92.0, average: 95.2 },
  { name: 'OpenVLA-OFT', spatial: 97.6, object: 98.4, goal: 97.9, long: 94.5, average: 97.1 },
  { name: 'OpenVLA-OFT + VGGT-Ω tokens', spatial: 99.3, object: 99.2, goal: 99.0, long: 96.7, average: 98.5, highlight: true },
];

export const LIBERO_SUITES = [
  ['average', 'Average'], ['spatial', 'Spatial'], ['object', 'Object'], ['goal', 'Goal'], ['long', 'Long'],
] as const;
