import { defineConfig } from 'vite';
import { strings } from './src/ui/strings.ts';

export default defineConfig({
  base: './',
  build: { target: 'es2022' },
  plugins: [{
    name: 'auditable-player-text',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'player-text.json', source: JSON.stringify(strings) });
    },
  }],
});
