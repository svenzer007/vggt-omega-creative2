import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SfMWalkthrough } from './SfMWalkthrough';

afterEach(cleanup);

describe('SfM walkthrough', () => {
  it('moves through stages and resets all teaching controls', () => {
    render(<SfMWalkthrough />);
    expect(screen.getByRole('heading', { name: /Observe the same scene/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Next stage/i }));
    expect(screen.getByRole('heading', { name: /Relate measurements/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Feature-based/i }));
    fireEvent.change(screen.getByRole('slider', { name: /Measurement noise/i }), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: /^Reset$/i }));
    expect(screen.getByRole('heading', { name: /Observe the same scene/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Marker-based/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('slider', { name: /Measurement noise/i })).toHaveValue('1.5');
  });

  it('exposes computed residuals at the refinement stage', () => {
    render(<SfMWalkthrough />);
    fireEvent.click(screen.getByRole('tab', { name: /6\. Refine/i }));
    expect(screen.getByRole('heading', { name: /Measure reprojection error/i })).toBeInTheDocument();
    expect(screen.getByText('Before')).toBeInTheDocument();
    expect(screen.getByText('After')).toBeInTheDocument();
    expect(screen.getByText(/point-only reprojection refinement/i)).toBeInTheDocument();
  });
});

