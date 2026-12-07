import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // E2E-набори працюють з однією базою даних, тому запускаються послідовно.
    fileParallelism: false,
  },
});
