import { booleanAt, literalAt, numberAt, objectAt } from '../core/validation';

export const SETTINGS_KEY = 'standing-wave.settings';
export interface PlayerSettings {
  version: 2;
  brightness: number;
  softFlashes: boolean;
  alternateColors: boolean;
  volume: number;
  localFeedback: boolean;
  captions: boolean;
}
export const defaultSettings: Readonly<PlayerSettings> = Object.freeze({ version: 2, brightness: 1, softFlashes: false, alternateColors: false, volume: 0.65, localFeedback: true, captions: false });
type SettingsStorage = Pick<Storage, 'getItem' | 'setItem'>;
type StorageProvider = () => SettingsStorage;
const browserStorage: StorageProvider = () => window.localStorage;

export function parseSettings(value: unknown): PlayerSettings {
  const legacy = value !== null && typeof value === 'object' && 'version' in value && value.version === 1;
  const data = objectAt(value, 'settings', ['version', 'brightness', 'softFlashes', 'alternateColors', 'volume', 'localFeedback', ...(legacy ? [] : ['captions'])]);
  literalAt(data.version, 'settings.version', legacy ? 1 : 2);
  return { version: 2, captions: legacy ? false : booleanAt(data.captions, 'settings.captions'), brightness: numberAt(data.brightness, 'settings.brightness', 0.6, 1.8),
    softFlashes: booleanAt(data.softFlashes, 'settings.softFlashes'), alternateColors: booleanAt(data.alternateColors, 'settings.alternateColors'),
    volume: numberAt(data.volume, 'settings.volume', 0, 1), localFeedback: booleanAt(data.localFeedback, 'settings.localFeedback') };
}

export function readSettings(storage: StorageProvider = browserStorage): { status: 'empty' | 'ready' | 'unavailable' | 'invalid' | 'newer'; settings: PlayerSettings } {
  const fallback = { ...defaultSettings };
  let text: string | null;
  try { text = storage().getItem(SETTINGS_KEY); } catch { return { status: 'unavailable', settings: fallback }; }
  if (text === null) return { status: 'empty', settings: fallback };
  try {
    const value: unknown = JSON.parse(text);
    if (value !== null && typeof value === 'object' && 'version' in value && typeof value.version === 'number' && value.version > 2) return { status: 'newer', settings: fallback };
    return { status: 'ready', settings: parseSettings(value) };
  } catch { return { status: 'invalid', settings: fallback }; }
}

/** An explicit preference change is usable in memory even if storage fails.
 * Recheck the stored version before writing; an older tab must not erase newer
 * settings. This key is independent of campaign progress and physical saves. */
export function saveSettings(settings: PlayerSettings, storage: StorageProvider = browserStorage): 'saved' | 'unavailable' | 'newer' {
  const validated = parseSettings(settings), current = readSettings(storage);
  if (current.status === 'unavailable' || current.status === 'newer') return current.status;
  try { storage().setItem(SETTINGS_KEY, JSON.stringify(validated)); return 'saved'; } catch { return 'unavailable'; }
}
