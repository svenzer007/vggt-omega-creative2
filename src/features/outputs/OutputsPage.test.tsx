import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { confAtPercentile, confPercentile, makePlaceholderSample } from './data/loadSample';

afterEach(() => { cleanup(); window.location.hash = ''; });

describe('Understanding the Outputs page', () => {
  it('labels the teaching scene, links to the Lab and falls back without WebGL', async () => {
    window.location.hash = '#/outputs';
    render(<App />);
    expect(await screen.findByText(/Teaching scene: synthetic room with known geometry/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Try it in the 3D Lab/ })).toHaveAttribute('href', '#/lab');
    expect(screen.getByText(/needs WebGL/i)).toBeInTheDocument();
    expect(screen.getByText(/1 · Pixel/)).toBeInTheDocument();
  });

  it('switches the results table', async () => {
    window.location.hash = '#/outputs';
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /ETH3D/ }));
    expect(screen.getByText(/Camera AUC@3° on ETH3D/)).toBeInTheDocument();
  });
});

describe('sample data', () => {
  const s = makePlaceholderSample();
  it('matches the documented format', () => {
    expect(s.placeholder).toBe(true);
    expect(s.frames).toHaveLength(3);
    for (const f of s.frames) {
      expect(f.depth).toHaveLength(s.width * s.height);
      expect(f.conf).toHaveLength(s.width * s.height);
      expect(f.rgb).toHaveLength(s.width * s.height * 4);
      expect(f.poseEnc).toHaveLength(9);
    }
  });
  it('maps confidence to percentiles and back', () => {
    const c = confAtPercentile(s, 50);
    expect(Math.abs(confPercentile(s, c) - 50)).toBeLessThan(2);
  });
});
