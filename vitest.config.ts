import { availableParallelism } from 'node:os'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['packages/*/src/**/*.test.ts', 'packages/*/src/**/*.test.tsx'],
    environment: 'node',
    // Each concurrent CLI test is a process of its own.
    maxConcurrency: Math.min(6, availableParallelism()),
  },
})
