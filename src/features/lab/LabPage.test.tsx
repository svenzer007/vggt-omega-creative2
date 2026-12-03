import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';

/** A two-frame scene with a handful of points, served in place of public/lab/<id>/. */
function tinyScene() {
  const c2w = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const frame = (t: number, i: number) => ({
    t, image: `frames/0${i}.jpg`, depth: `depth/0${i}.png`, conf: `conf/0${i}.png`,
    c2w, fovY: 64, fovX: 97, K: [300, 300, 344, 192], sharpness: 1,
  });
  const meta = {
    id: 'place-1', title: 'Home office', duration: 2.5, video: 'video.mp4', poster: 'poster.jpg', model: 'VGGT-Ω',
    input: { width: 688, height: 384, frames: 2, mode: 'balanced', sampling: 'sharpest' },
    runtime: { seconds: 8.1, peakMemoryGB: 7.8, gpu: 'GPU' },
    points: { file: 'points.bin', count: 30, stride: 12, mid: [0, 0, 0], half: [4, 4, 4] },
    depthLog: [0, 1], scale: 1,
    frames: [frame(0.5, 0), frame(1.5, 1)],
  };
  const points = new Uint8Array(30 * 12);
  for (let i = 0; i < 30; i++) points[i * 12 + 9] = 200;
  return { meta, points };
}

function serve(fail = false) {
  const { meta, points } = tinyScene();
  vi.stubGlobal('fetch', vi.fn((url: string) => {
    if (fail) return Promise.resolve(new Response('missing', { status: 404 }));
    if (url.endsWith('scene.json')) return Promise.resolve(new Response(JSON.stringify(meta)));
    if (url.endsWith('points.bin')) return Promise.resolve(new Response(points));
    return Promise.resolve(new Response('', { status: 404 }));
  }));
}

async function openLab() {
  window.location.hash = '#/lab';
  render(<App />);
  await screen.findByRole('heading', { level: 1, name: /Inspecting a reconstruction from every angle/i });
}

beforeEach(() => serve());

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.location.hash = '';
});

describe('3D Reconstruction Lab', () => {
  it('loads a precomputed scene and explains what it shows', async () => {
    await openLab();
    expect(await screen.findByText(/2\.5 s video → 2 frames/)).toBeInTheDocument();
    expect(screen.getByText(/8\.1 s to reconstruct/)).toBeInTheDocument();
    expect(screen.getByText(/needs WebGL/i)).toBeInTheDocument();
    const scenes = within(screen.getByRole('radiogroup', { name: /Choose a scene/i })).getAllByRole('radio');
    expect(scenes).toHaveLength(3);
    expect(scenes[0]).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText(/Frame 1 of 2/)).toBeInTheDocument();
    expect(screen.getAllByRole('option')).toHaveLength(2);
  });

  it('switches to the side-by-side play-through and its camera views', async () => {
    await openLab();
    await screen.findByText(/2\.5 s video → 2 frames/);
    fireEvent.click(screen.getByRole('radio', { name: 'Video ⇄ 3D' }));
    expect(screen.getByLabelText(/Input video: Home office/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: /Video position/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Build up/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('radio', { name: 'Chase' })).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByRole('radio', { name: 'Phone’s view' }));
    expect(screen.getByText(/seen through the estimated camera/i)).toBeInTheDocument();
  });

  it('offers the build script as a download', async () => {
    await openLab();
    expect(screen.getByRole('link', { name: /Download build_lab_scene\.py/i })).toHaveAttribute('download', 'build_lab_scene.py');
  });

  it('keeps uploads disabled until a GPU backend exists', async () => {
    await openLab();
    expect(screen.getByRole('button', { name: /Upload a video/i })).toBeDisabled();
    expect(screen.queryByLabelText(/file/i)).not.toBeInTheDocument();
  });

  it('reports a scene that fails to load', async () => {
    vi.unstubAllGlobals();
    serve(true);
    await openLab();
    expect(await screen.findByText(/Could not load this scene/i)).toBeInTheDocument();
  });
});
