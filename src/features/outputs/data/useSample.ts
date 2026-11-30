import { useEffect, useState } from 'react';
import { loadSample, makePlaceholderSample } from './loadSample';
import type { Sample } from './types';

/**
 * Loads the real VGGT-Ω sample from public/samples/vggt-omega/ if it exists,
 * otherwise falls back to the placeholder (clearly marked as such).
 */
export function useSample(): { sample: Sample | null; error: string | null } {
  const [sample, setSample] = useState<Sample | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const fallback = (why: string | null) => {
      if (!alive) return;
      setSample(makePlaceholderSample());
      setError(why);
    };
    if (typeof fetch !== 'function' || typeof Image === 'undefined') { fallback(null); return () => { alive = false; }; }
    loadSample()
      .then((s) => { if (alive) setSample(s); })
      .catch((e: unknown) => {
        const msg = e instanceof Error ? e.message : String(e);
        // No manifest (or no network) just means "no real sample yet". A manifest whose files are broken is worth showing.
        fallback(/\.bin|expected|decode|image/i.test(msg) ? msg : null);
      });
    return () => { alive = false; };
  }, []);
  return { sample, error };
}
