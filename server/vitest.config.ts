import { defineConfig } from 'vitest/config'

// Test files share one Postgres database (each test starts with reset()/TRUNCATE), so files must not run in parallel.
export default defineConfig({ test: { fileParallelism: false } })
