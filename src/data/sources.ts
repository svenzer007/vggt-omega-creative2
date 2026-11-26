export interface SourceLink {
  label: string;
  description: string;
  href?: string;
}

export const sourceLinks: readonly SourceLink[] = [
  {
    label: 'Official paper',
    description: 'CVPR 2026 open-access paper',
    href: 'https://openaccess.thecvf.com/content/CVPR2026/html/Wang_VGGT-ohm_CVPR_2026_paper.html',
  },
  {
    label: 'Project page',
    description: 'Authors’ project overview and examples',
    href: 'https://vggt-omega.github.io/',
  },
  {
    label: 'Model code',
    description: 'Official VGGT-Ω implementation',
    href: 'https://github.com/facebookresearch/vggt-omega',
  },
  {
    label: 'References',
    description: 'Paper metadata and citation',
    href: 'https://arxiv.org/abs/2605.15195',
  },
  {
    label: 'Course site repository',
    description: 'Coming soon',
  },
];
