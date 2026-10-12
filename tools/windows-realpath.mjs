/* global queueMicrotask */
import process from 'node:process';
import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { realpathSync } from 'node:fs';

// Vite's optional mapped-drive discovery has no timeout in the pinned version.
// Keep its safe realpath fallback for this local-drive process. UNC working
// directories retain upstream behavior; no network mapping is changed.
if (process.platform === 'win32' && !realpathSync.native(process.cwd()).startsWith('\\\\')) {
  const original = childProcess.exec;
  childProcess.exec = function(command, ...rest) {
    if (command === 'net use' && rest[0]?.windowsHide === true && typeof rest[1] === 'function') {
      queueMicrotask(() => rest[1](new Error('Local tooling: skip optional mapped-drive lookup'), '', ''));
      return undefined;
    }
    return original.call(this, command, ...rest);
  };
  syncBuiltinESMExports();
}
