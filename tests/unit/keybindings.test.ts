import { expect, it } from 'vitest';
import { actionForKey, BINDINGS_KEY, defaultBindings, parseBindings, readBindings, saveBindings } from '../../src/game/keybindings';

function memory(text: string | null = null) {
  let value = text;
  return { value: () => value, storage: () => ({ getItem: (key: string) => { expect(key).toBe(BINDINGS_KEY); return value; },
    setItem: (key: string, text: string) => { expect(key).toBe(BINDINGS_KEY); value = text; } }) };
}
it('preserves default aliases and round-trips owned remaps outside physical saves', () => {
  const value = defaultBindings(), store = memory();
  expect(actionForKey(value, 'ArrowUp')).toBe('up'); expect(actionForKey(value, 'ShiftRight')).toBe('sneak');
  expect(actionForKey(value, 'Tab')).toBeUndefined(); value.bindings.hum = ['KeyU', 'KeyY'];
  expect(saveBindings(value, store.storage)).toBe('saved');
  const loaded = readBindings(store.storage); expect(loaded.status).toBe('ready'); expect(loaded.value).toEqual(value);
  loaded.value.bindings.hum[0] = 'KeyI'; expect(readBindings(store.storage).value.bindings.hum).toEqual(['KeyU', 'KeyY']);
  expect(defaultBindings().bindings.hum).toEqual(['KeyH']);
});
it('rejects ambiguous, unbound, reserved and malformed bindings before writing', () => {
  for (const keys of [[], ['KeyW'], ['KeyU', 'KeyU'], ['KeyU', 'KeyY', 'KeyI'], ['Escape'], ['Tab'], ['Enter'], ['MetaLeft'], ['F5'], ['KeyUnknown'], [5]]) {
    const value = defaultBindings() as unknown as { bindings: { hum: unknown[] } }; value.bindings.hum = keys;
    const store = memory(); expect(() => parseBindings(value)).toThrow();
    expect(() => saveBindings(value as ReturnType<typeof defaultBindings>, store.storage)).toThrow(); expect(store.value()).toBeNull();
  }
  for (const value of [null, {}, { ...defaultBindings(), version: 0 }, { ...defaultBindings(), extra: true }, { version: 1, bindings: {} }]) expect(() => parseBindings(value)).toThrow();
});
it('preserves future records and recovers corrupt data only after explicit edits', () => {
  const future = memory('{"version":2,"keep":true}'); expect(readBindings(future.storage).status).toBe('newer');
  expect(saveBindings(defaultBindings(), future.storage)).toBe('newer'); expect(future.value()).toBe('{"version":2,"keep":true}');
  const invalid = memory('{'); expect(readBindings(invalid.storage).status).toBe('invalid'); expect(invalid.value()).toBe('{');
  expect(saveBindings(defaultBindings(), invalid.storage)).toBe('saved'); expect(readBindings(invalid.storage).status).toBe('ready');
});
it('contains denied storage access, reads and writes', () => {
  const denied = () => { throw new Error('Denied'); };
  for (const storage of [denied, () => ({ getItem: denied, setItem: denied }), () => ({ getItem: () => null, setItem: denied })]) {
    expect(saveBindings(defaultBindings(), storage)).toBe('unavailable');
  }
  expect(readBindings(denied)).toEqual({ status: 'unavailable', value: defaultBindings() });
});
