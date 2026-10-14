import { actionForKey, allowedKeys, defaultBindings, keyActions, parseBindings, readBindings, saveBindings, type KeyBindings } from './keybindings';
import { strings } from '../ui/strings';

export function bindingPanel(onChange: (value: KeyBindings) => void, onEdit: () => void) {
  const initial = readBindings(); let current = initial.value;
  const panel = document.querySelector<HTMLDetailsElement>('#keybindings')!;
  const rows = document.querySelector('#binding-rows')!, note = document.querySelector('#binding-note')!;
  const labels = { up: strings.keyUp, down: strings.keyDown, left: strings.keyLeft, right: strings.keyRight,
    sneak: strings.keySneak, run: strings.keyRun, hum: strings.keyHum, clap: strings.keyClap, throw: strings.keyThrow,
    interact: strings.keyInteract, deeper: strings.keyDeeper, sharper: strings.keySharper, pause: strings.keyPause };
  const names: Record<string, string> = { Space: 'Space', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift',
    ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', BracketLeft: '[', BracketRight: ']',
    Minus: '-', Equal: '=', Comma: ',', Period: '.', Slash: '/', Backslash: '\\', Semicolon: ';', Quote: "'" };
  panel.querySelector('summary')!.textContent = strings.keysTitle;
  panel.querySelector('.binding-help')!.textContent = strings.keysHelp;
  const reset = panel.querySelector<HTMLButtonElement>('#binding-reset')!; reset.textContent = strings.keysReset;
  const feedback = (status: string) => status === 'saved' ? strings.keysSaved : status === 'newer' ? strings.keysNewer
    : status === 'invalid' ? strings.keysInvalid : status === 'unavailable' ? strings.keysUnavailable : '';
  note.textContent = feedback(initial.status);
  const selects: { action: typeof keyActions[number]; slot: number; select: HTMLSelectElement }[] = [];
  const render = () => { for (const { action, slot, select } of selects) select.value = current.bindings[action][slot] ?? ''; };
  const save = () => { onChange(current); note.textContent = feedback(saveBindings(current)); render(); };
  // Native option trees are needed only while editing. Keep the closed room
  // small for browser layout, accessibility inspection and test tracing.
  const populate = () => {
  if (selects.length) return;
  for (const action of keyActions) {
    const row = document.createElement('fieldset'), legend = document.createElement('legend'); legend.textContent = labels[action]; row.append(legend);
    for (let slot = 0; slot < 2; slot++) {
      const label = document.createElement('label'), select = document.createElement('select');
      label.append(slot === 0 ? strings.keysPrimary : strings.keysAlternate);
      select.id = `binding-${action}-${slot}`; select.setAttribute('aria-label', `${labels[action]} ${slot === 0 ? strings.keysPrimary : strings.keysAlternate}`);
      for (const code of [...(slot ? [''] : []), ...allowedKeys]) {
        const option = document.createElement('option'); option.value = code;
        option.textContent = code ? names[code] ?? code.replace(/^Key|^Digit/, '') : strings.keysNone; select.append(option);
      }
      select.addEventListener('change', () => {
        onEdit(); const code = select.value, owner = code ? actionForKey(current, code) : undefined;
        if (owner && (owner !== action || current.bindings[action][1 - slot] === code)) {
          note.textContent = `${strings.keysConflict} ${labels[owner]}.`; render(); return;
        }
        const next = structuredClone(current); next.bindings[action][slot] = code;
        next.bindings[action] = next.bindings[action].filter(Boolean); current = parseBindings(next); save();
      });
      label.append(select); row.append(label); selects.push({ action, slot, select });
    }
    rows.append(row);
  }
  render();
  };
  reset.addEventListener('click', () => { onEdit(); current = defaultBindings(); save(); });
  panel.addEventListener('toggle', () => {
    if (panel.open) { onEdit(); populate(); }
    else { rows.replaceChildren(); selects.length = 0; }
  });
  if (panel.open) populate();
  return current;
}
