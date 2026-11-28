import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from '../../App';

afterEach(() => {
  cleanup();
  window.location.hash = '';
});

async function openRobotics() {
  window.location.hash = '#/robotics';
  render(<App />);
  await screen.findByRole('heading', { level: 1, name: /What a robot could do with VGGT-Ω/i });
}

describe('Robotics page', () => {
  it('falls back gracefully without WebGL and keeps the story readable', async () => {
    await openRobotics();
    expect(screen.getByText(/needs WebGL/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Grasping what depth cameras miss/i })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: /Play-through position/i })).toBeInTheDocument();
  });

  it('switches between the four showcases', async () => {
    await openRobotics();
    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(4);
    fireEvent.click(tabs[2]);
    expect(await screen.findByRole('heading', { level: 2, name: /Crossing a crowded concourse/i })).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByRole('tab')[2]).toHaveAttribute('aria-selected', 'true'));
  });

  it('expands a small showcase and filters by field', async () => {
    await openRobotics();
    const card = document.getElementById('app-policy')!;
    const toggle = within(card).getByRole('button', { name: /Explore/i });
    fireEvent.click(toggle);
    expect(within(card).getByRole('button', { name: /Close/i })).toHaveAttribute('aria-expanded', 'true');
    expect(within(card).getByText(/What’s still missing/i)).toBeInTheDocument();
    expect(within(card).getByText(/LIBERO success, paper Table 3/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Navigation/ }));
    expect(document.querySelectorAll('.app-card')).toHaveLength(3);
  });

  it('shows the paper’s LIBERO numbers for each suite', async () => {
    await openRobotics();
    const panel = screen.getByRole('region', { name: /Frozen scene tokens lift a strong policy/i });
    expect(within(panel).getByText(/\+1\.4 points/)).toBeInTheDocument();
    fireEvent.click(within(panel).getByRole('radio', { name: 'Long' }));
    expect(within(panel).getByText(/\+2\.2 points/)).toBeInTheDocument();
  });
});
