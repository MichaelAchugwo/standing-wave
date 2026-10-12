import process from 'node:process';
import './windows-realpath.mjs';

const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== '--config')) throw new Error('Usage: node tools/build.mjs [--config path]');
const { build } = await import('vite');
await build(args.length ? { configFile: args[1] } : {});
