import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { emitBuildInfo, sourceProvenance } from './provenance.ts';
import type { SourceProvenance } from './provenance.ts';

const repositoryRoot = fileURLToPath(new URL('../..', import.meta.url));
const output = fileURLToPath(new URL('../../artifacts/perf-preflight/dist', import.meta.url));
let source: SourceProvenance;

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: './',
  build: { target: 'es2022', outDir: '../../artifacts/perf-preflight/dist', emptyOutDir: true },
  plugins: [{
    name: 'benchmark-build-provenance',
    async buildStart() { source = await sourceProvenance(repositoryRoot); },
    async writeBundle() { await emitBuildInfo(repositoryRoot, output, source); },
  }],
});

