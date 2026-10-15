import { expect, it } from 'vitest';
import { defaultSettings, parseSettings, readSettings, saveSettings, SETTINGS_KEY } from '../../src/game/settings';

function memory(initial: string | null = null) {
  let value = initial;
  return { value: () => value, storage: () => ({ getItem: (key: string) => { expect(key).toBe(SETTINGS_KEY); return value; },
    setItem: (key: string, text: string) => { expect(key).toBe(SETTINGS_KEY); value = text; } }) };
}
it('round-trips comfort and audio preferences independently of campaign saves', () => {
  const store = memory(); expect(readSettings(store.storage)).toEqual({ status: 'empty', settings: defaultSettings });
  const preferences = { ...defaultSettings, brightness: 0.6, softFlashes: true, alternateColors: true, volume: 0, localFeedback: false, captions: true };
  expect(saveSettings(preferences, store.storage)).toBe('saved'); expect(readSettings(store.storage).settings).toEqual(preferences);
  const copy = readSettings(store.storage).settings; copy.volume = 1;
  expect(readSettings(store.storage).settings.volume).toBe(0); expect(defaultSettings.volume).toBe(0.65);
});
it('rejects invalid preference records and never writes malformed values', () => {
  for (const value of [null, [], {}, { ...defaultSettings, version: 0 }, { ...defaultSettings, brightness: 0.59 },
    { ...defaultSettings, brightness: 1.81 }, { ...defaultSettings, volume: -0.01 }, { ...defaultSettings, volume: 1.01 },
    { ...defaultSettings, volume: NaN }, { ...defaultSettings, volume: '0' }, { ...defaultSettings, softFlashes: 1 },
    { ...defaultSettings, localFeedback: null }, { ...defaultSettings, captions: 'true' }, { ...defaultSettings, url: 'https://example.com' }]) {
    expect(() => parseSettings(value)).toThrow(); expect(readSettings(memory(JSON.stringify(value)).storage).status).toBe('invalid');
  }
  const store = memory(); expect(() => saveSettings({ ...defaultSettings, volume: Infinity }, store.storage)).toThrow(); expect(store.value()).toBeNull();
});
it('migrates version-one preferences in memory without writing until a user change', () => {
  const legacy = JSON.stringify({ version: 1, brightness: 1.2, softFlashes: true, alternateColors: true, volume: 0.3, localFeedback: false });
  const store = memory(legacy), result = readSettings(store.storage);
  expect(result.status).toBe('ready'); expect(result.settings).toEqual({ version: 2, brightness: 1.2, softFlashes: true, alternateColors: true, volume: 0.3, localFeedback: false, captions: false });
  expect(store.value()).toBe(legacy);
  expect(saveSettings({ ...result.settings, captions: true }, store.storage)).toBe('saved'); expect(JSON.parse(store.value()!).version).toBe(2);
  expect(readSettings(store.storage).settings.captions).toBe(true);
});
it('preserves newer data and repairs corrupt data only after an explicit preference change', () => {
  const future = memory('{"version":3,"unrecognized":"retain"}');
  expect(readSettings(future.storage).status).toBe('newer'); expect(saveSettings({ ...defaultSettings }, future.storage)).toBe('newer');
  expect(future.value()).toBe('{"version":3,"unrecognized":"retain"}');
  const corrupt = memory('{'); expect(readSettings(corrupt.storage).status).toBe('invalid'); expect(corrupt.value()).toBe('{');
  expect(saveSettings({ ...defaultSettings, volume: 0.4 }, corrupt.storage)).toBe('saved'); expect(readSettings(corrupt.storage).settings.volume).toBe(0.4);
});
it('contains storage access, read and quota failures without claiming persistence', () => {
  const denied = () => { throw new Error('Denied'); };
  const providers = [denied, () => ({ getItem: denied, setItem: denied }), () => ({ getItem: () => null, setItem: denied })];
  for (const storage of providers) expect(saveSettings({ ...defaultSettings }, storage)).toBe('unavailable');
  expect(readSettings(denied)).toEqual({ status: 'unavailable', settings: defaultSettings });
});
