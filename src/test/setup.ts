import '@testing-library/jest-dom/vitest';

Object.defineProperty(window, 'scrollTo', { value: () => undefined, writable: true });

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  }),
});

// jsdom has no WebGL; pages that check for it should take their fallback path quietly.
Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', { value: () => null, writable: true });
