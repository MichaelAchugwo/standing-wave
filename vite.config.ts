import { defineConfig } from 'vite';
import { strings } from './src/ui/strings.ts';
import { resolve } from 'node:path';
import { emitBuildInfo, sourceProvenance } from './tools/perf-preflight/provenance.ts';
import type { SourceProvenance } from './tools/perf-preflight/provenance.ts';
import { emitOfflineWorker } from './tools/offline/build.ts';
let source: SourceProvenance;

export default defineConfig({
  base: './',
  define: { 'import.meta.env.VITE_OFFLINE_ENABLED': 'true' },
  build: { target: 'es2022', rolldownOptions: { input: { index: resolve('index.html'), bench: resolve('bench.html'), room: resolve('room.html') } } },
  plugins: [{
    name: 'auditable-player-text',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'player-text.json', source: JSON.stringify(strings) });
    },
  }, {
    name: 'full-build-provenance',
    async buildStart() { source = await sourceProvenance(resolve('.'), 'acoustic-lab'); },
    async writeBundle() {
      await emitOfflineWorker(resolve('dist'), source.fingerprint);
      await emitBuildInfo(resolve('.'), resolve('dist'), source);
    },
  }],
});
