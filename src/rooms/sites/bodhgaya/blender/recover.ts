import type * as THREE from 'three';

// A browser can take its graphics away from a page: phones do so when memory runs short or while
// another app is in front. The packed pictures of this site exist only on the graphics chip, so it
// cannot be put back together from what is left, and while loading the page would wait for ever.
// It opens again instead: as before if it was only out of sight; without packing if that fails in
// plain view; and if that fails too, as the lighter room.

const KEY = 'mahabodhi-lost';
const read = () => { try { return Number(sessionStorage.getItem(KEY)) || 0; } catch { return 0; } };

/** how often this visit has lost the graphics while in view */
export const losses = read;

export function recover(renderer: THREE.WebGLRenderer) {
  let hiddenAt = document.hidden ? performance.now() : -Infinity;
  const seen = () => { if (document.hidden) hiddenAt = performance.now(); };
  document.addEventListener('visibilitychange', seen);
  renderer.domElement.addEventListener('webglcontextlost', () => {
    const away = document.hidden || performance.now() - hiddenAt < 5000;
    const n = read() + (away ? 0 : 1);
    let kept = true;
    try { sessionStorage.setItem(KEY, String(n)); } catch { kept = false; }
    console.warn(`mahabodhi: graphics lost ${away ? 'while out of sight' : `in view, ${n}`}`);
    const again = () => {
      const url = new URL(location.href);
      // (where nothing can be remembered, never risk opening it over and over)
      if (n > 1 || !kept) url.searchParams.delete('site');
      if (url.href === location.href) location.reload();
      else location.replace(url);
    };
    if (!document.hidden) setTimeout(again, 400);
    else document.addEventListener('visibilitychange', again, { once: true });
  }, { once: true });
}
