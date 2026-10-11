import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { emitBuildInfo, sourceProvenance } from '../perf-preflight/provenance.ts';
import type { SourceProvenance } from '../perf-preflight/provenance.ts';
let source: SourceProvenance;
export default defineConfig({ root: resolve('tools/acoustic-lab'), base: './',
  build: { outDir: resolve('artifacts/acoustic-lab-build'), emptyOutDir: true, target: 'es2022' },
  plugins: [{ name: 'full-acoustic-provenance',
    async buildStart() { source = await sourceProvenance(resolve('.'), 'acoustic-lab'); },
    async writeBundle() { await emitBuildInfo(resolve('.'), resolve('artifacts/acoustic-lab-build'), source); },
  }] });
