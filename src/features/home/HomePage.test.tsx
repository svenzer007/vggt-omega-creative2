import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import HomePage from '../../pages/HomePage';

afterEach(cleanup);

describe('Home learning journey', () => {
  it('updates the hero concept through all three states', () => {
    render(<MemoryRouter><HomePage /></MemoryRouter>);
    expect(screen.getByText(/Three images record appearance/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Relate/i }));
    expect(screen.getByText(/Colored observations identify/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Reconstruct/i }));
    expect(screen.getByText(/Shared rays constrain/i)).toBeInTheDocument();
  });

  it('links to every section after Home with the existing router paths', () => {
    render(<MemoryRouter><HomePage /></MemoryRouter>);
    const expected = [
      ['Structure from Motion', '/structure-from-motion'],
      ['Inside VGGT-Ω', '/inside-vggt-omega'],
      ['Understanding the Outputs', '/outputs'],
      ['3D Reconstruction Lab', '/lab'],
      ['Robotics Applications', '/robotics'],
    ] as const;
    expected.forEach(([name, path]) => {
      const matchingLinks = screen.getAllByRole('link', { name: new RegExp(name, 'i') });
      expect(matchingLinks.some((link) => link.getAttribute('href') === path)).toBe(true);
    });
  });
});

