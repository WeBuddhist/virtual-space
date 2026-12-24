import type * as THREE from 'three';
import { earlierUrl, LOST, losses } from '../which';

// A browser can take its graphics away from a page: phones do so when memory runs short or while
// another app is in front. The packed pictures of this site exist only on the graphics chip, so it
// cannot be put back together from what is left, and while loading the page would wait for ever.
// It opens again instead: as before if it was only out of sight; without packing if that fails in
// plain view; and if that fails too, as the earlier, lighter temple (../which.ts).

export function recover(renderer: THREE.WebGLRenderer) {
  let hiddenAt = document.hidden ? performance.now() : -Infinity;
  const seen = () => { if (document.hidden) hiddenAt = performance.now(); };
  document.addEventListener('visibilitychange', seen);
  renderer.domElement.addEventListener('webglcontextlost', () => {
    const away = document.hidden || performance.now() - hiddenAt < 5000;
    const n = losses() + (away ? 0 : 1);
    let kept = true;
    try { sessionStorage.setItem(LOST, String(n)); } catch { kept = false; }
    console.warn(`mahabodhi: graphics lost ${away ? 'while out of sight' : `in view, ${n}`}`);
    const again = () => {
      // (where nothing can be remembered, never risk opening it over and over)
      if (n > 1 || !kept) location.replace(earlierUrl(location.href));
      else location.reload();
    };
    if (!document.hidden) setTimeout(again, 400);
    else document.addEventListener('visibilitychange', again, { once: true });
  }, { once: true });
}
