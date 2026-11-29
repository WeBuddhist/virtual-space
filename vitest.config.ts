import { defineConfig } from 'vitest/config';

// unit tests run in plain Node: the avatar, foliage and quality rules need no browser
export default defineConfig({
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
