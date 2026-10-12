import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { emitBuildInfo, sourceProvenance } from '../perf-preflight/provenance.ts';
import type { SourceProvenance } from '../perf-preflight/provenance.ts';
let source: SourceProvenance;
export default defineConfig({ base: './',
  build: { outDir: resolve('artifacts/room-build'), emptyOutDir: true, target: 'es2022', rolldownOptions: { input: resolve('room.html') } },
  plugins: [{ name: 'room-provenance',
    async buildStart() { source = await sourceProvenance(resolve('.'), 'room-prototype'); },
    async writeBundle() { await emitBuildInfo(resolve('.'), resolve('artifacts/room-build'), source); },
  }] });
