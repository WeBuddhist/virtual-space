import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { defineConfig, type Plugin } from 'vite';
import { audioStudio } from './studio/plugin';

const SERVER = process.env.RITRO_SERVER ?? 'http://localhost:8787';

/** Cloudflare sends .glb files as they are, though the temple's shapes zip to two thirds. The built
 *  copies are zipped under the same names; `glb` in blender/stone.ts opens them again. */
const zipShapes = (dir = 'dist/models/mahabodhi/'): Plugin => ({
  name: 'zip-shapes',
  apply: 'build',
  closeBundle() {
    for (const f of readdirSync(dir)) if (f.endsWith('.glb')) writeFileSync(dir + f, gzipSync(readFileSync(dir + f), { level: 9 }));
  },
});

export default defineConfig({
  plugins: [audioStudio(), zipShapes()],
  build: { target: 'es2022' },
  server: {
    port: 5173,
    proxy: {
      '/presence': { target: SERVER.replace(/^http/, 'ws'), ws: true },
      '/rooms': { target: SERVER },
      '/ice': { target: SERVER },
      // sign-in calls, which the Worker passes on to the WeBuddhist backend
      '/api': { target: SERVER },
    },
  },
});
