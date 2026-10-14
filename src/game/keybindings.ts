import { arrayAt, literalAt, objectAt } from '../core/validation';

export const BINDINGS_KEY = 'standing-wave.keys';
export const keyActions = ['up', 'down', 'left', 'right', 'sneak', 'run', 'hum', 'clap', 'throw', 'interact', 'deeper', 'sharper', 'pause'] as const;
export type KeyAction = typeof keyActions[number];
export interface KeyBindings { version: 1; bindings: Record<KeyAction, string[]> }
const defaults: KeyBindings = { version: 1, bindings: {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  sneak: ['ShiftLeft', 'ShiftRight'], run: ['Space'], hum: ['KeyH'], clap: ['KeyC'], throw: ['KeyQ'], interact: ['KeyE'],
  deeper: ['BracketLeft'], sharper: ['BracketRight'], pause: ['KeyP'],
} };
export const allowedKeys = [
  ...Array.from({ length: 26 }, (_, i) => `Key${String.fromCharCode(65 + i)}`),
  ...Array.from({ length: 10 }, (_, i) => `Digit${i}`),
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'Space',
  'BracketLeft', 'BracketRight', 'Minus', 'Equal', 'Comma', 'Period', 'Slash', 'Backslash', 'Semicolon', 'Quote',
] as const;
export function defaultBindings(): KeyBindings { return structuredClone(defaults); }
export function parseBindings(value: unknown): KeyBindings {
  const data = objectAt(value, 'keys', ['version', 'bindings']), bindings = objectAt(data.bindings, 'keys.bindings', [...keyActions]);
  literalAt(data.version, 'keys.version', 1);
  const used = new Set<string>(), result = defaultBindings();
  for (const action of keyActions) {
    const keys = arrayAt(bindings[action], `keys.${action}`);
    if (keys.length < 1 || keys.length > 2) throw new Error('Each action needs one or two keys.');
    result.bindings[action] = keys.map((code) => {
      if (typeof code !== 'string' || !allowedKeys.includes(code) || used.has(code)) throw new Error('Unknown or duplicate key binding.');
      used.add(code); return code;
    });
  }
  return result;
}
export function actionForKey(bindings: KeyBindings, code: string): KeyAction | undefined {
  return keyActions.find((action) => bindings.bindings[action].includes(code));
}
type StorageProvider = () => Pick<Storage, 'getItem' | 'setItem'>;
const browserStorage: StorageProvider = () => window.localStorage;
export function readBindings(storage: StorageProvider = browserStorage): { status: 'empty' | 'ready' | 'invalid' | 'newer' | 'unavailable'; value: KeyBindings } {
  const fallback = defaultBindings(); let text: string | null;
  try { text = storage().getItem(BINDINGS_KEY); } catch { return { status: 'unavailable', value: fallback }; }
  if (text === null) return { status: 'empty', value: fallback };
  try {
    const value: unknown = JSON.parse(text);
    if (value !== null && typeof value === 'object' && 'version' in value && typeof value.version === 'number' && value.version > 1) return { status: 'newer', value: fallback };
    return { status: 'ready', value: parseBindings(value) };
  } catch { return { status: 'invalid', value: fallback }; }
}
export function saveBindings(value: KeyBindings, storage: StorageProvider = browserStorage): 'saved' | 'newer' | 'unavailable' {
  const validated = parseBindings(value), current = readBindings(storage);
  if (current.status === 'newer' || current.status === 'unavailable') return current.status;
  try { storage().setItem(BINDINGS_KEY, JSON.stringify(validated)); return 'saved'; } catch { return 'unavailable'; }
}
