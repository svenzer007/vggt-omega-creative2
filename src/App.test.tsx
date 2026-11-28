import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './App';

afterEach(() => {
  cleanup();
  window.location.hash = '';
  document.body.style.overflow = '';
});

describe('site routes', () => {
  const pages = [
    ['#/', /From images to 3D/i],
    ['#/structure-from-motion', /Recovering motion and structure together/i],
    ['#/inside-vggt-omega', /A learned model for multi-view geometry/i],
    ['#/outputs', /Turning predictions into a 3D scene/i],
    ['#/lab', /Inspecting a reconstruction from every angle/i],
    ['#/robotics', /What a robot could do with VGGT-Ω/i],
  ] as const;

  it.each(pages)('renders %s', async (hash, heading) => {
    window.location.hash = hash;
    render(<App />);
    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument();
  });

  it('marks the current navigation entry and updates the title', async () => {
    window.location.hash = '#/outputs';
    render(<App />);
    const activeLinks = await screen.findAllByRole('link', { name: 'Outputs' });
    expect(activeLinks[0]).toHaveClass('is-active');
    await waitFor(() => expect(document.title).toBe('Understanding the Outputs · VGGT-Ω Explorer'));
  });

  it('navigates without reloading and supports the brand home link', async () => {
    window.location.hash = '#/robotics';
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: /What a robot could do/i });
    fireEvent.click(screen.getByRole('link', { name: /VGGT Omega Explorer, Home/i }));
    expect(await screen.findByRole('heading', { name: /From images to 3D/i })).toBeInTheDocument();
  });

  it('shows a useful not-found page for unknown routes', async () => {
    window.location.hash = '#/not-a-real-section';
    render(<App />);
    expect(await screen.findByRole('heading', { name: /This view is not part of the model/i })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Return home/i })).toHaveLength(2);
  });
});

describe('navigation and capability boundaries', () => {
  it('opens and closes the mobile menu with Escape', async () => {
    window.location.hash = '#/';
    render(<App />);
    await screen.findByRole('heading', { name: /From images to 3D/i });
    const button = screen.getByRole('button', { name: /Open navigation menu/i });
    fireEvent.click(button);
    expect(screen.getByRole('navigation', { name: /Mobile navigation/i })).toBeInTheDocument();
    expect(button).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('navigation', { name: /Mobile navigation/i })).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it('keeps upload and viewer controls disabled in Version 1', async () => {
    window.location.hash = '#/lab';
    render(<App />);
    await screen.findByRole('heading', { name: /Inspecting a reconstruction/i });
    expect(screen.getByRole('button', { name: /Choose photographs/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Orbit/i })).toBeDisabled();
    expect(screen.queryByLabelText(/file/i)).not.toBeInTheDocument();
  });

  it('exposes verified external sources and a disabled course repository item', async () => {
    window.location.hash = '#/';
    render(<App />);
    await screen.findByRole('heading', { name: /From images to 3D/i });
    expect(screen.getByRole('link', { name: /Official paper/i })).toHaveAttribute('target', '_blank');
    expect(screen.getByText('Course site repository')).toHaveAttribute('aria-disabled', 'true');
  });
});
