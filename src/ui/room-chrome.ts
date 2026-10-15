/**
 * Presentation-only UI state observer for room.html.
 * Reflects semantic state attributes onto document.body and HUD controls
 * without modifying gameplay, physics, or strings contracts.
 */

export type RoomVisualState =
  | 'briefing'
  | 'preparing'
  | 'running'
  | 'paused'
  | 'caught'
  | 'completed'
  | 'error';

function classifyRoomState(
  started: boolean,
  statusText: string,
  nextHallVisible: boolean,
  pauseLabel: string,
): RoomVisualState {
  const text = statusText.trim();
  if (
    text.startsWith('Room failed to start:') ||
    text.includes('graphics device stopped') ||
    text.includes('Audio could not start')
  ) {
    return 'error';
  }
  if (!started) return 'briefing';
  if (
    nextHallVisible ||
    text.startsWith('Reached the exit') ||
    text.startsWith('The drowned monastery lies behind you')
  ) {
    return 'completed';
  }
  if (text.startsWith('Caught.')) {
    return 'caught';
  }
  if (text.startsWith('Paused.') || pauseLabel.trim() === 'Resume') {
    return 'paused';
  }
  if (text.startsWith('Preparing room')) {
    return 'preparing';
  }
  return 'running';
}

function classifyInventory(inventoryText: string): string {
  const text = inventoryText.trim().toLowerCase();
  if (
    !text ||
    text.includes('empty') ||
    text.includes('on the ground') ||
    text.includes('in flight') ||
    text.includes('placed')
  ) {
    return 'empty';
  }
  if (text.includes('hand bell')) return 'handbell';
  if (text.includes('stone carried')) return 'stone';
  if (text.includes('cloak')) return 'cloak';
  return 'item';
}

function isThrowKey(code: string): boolean {
  const primary = document.querySelector<HTMLSelectElement>('#binding-throw-0')?.value ?? 'KeyQ';
  const secondary = document.querySelector<HTMLSelectElement>('#binding-throw-1')?.value ?? '';
  return code === primary || (secondary.length > 0 && code === secondary);
}

export function initRoomChrome(): void {
  if (typeof document === 'undefined') return;
  const body = document.body;
  if (!body) return;

  const statusEl = document.getElementById('status');
  const inventoryEl = document.getElementById('inventory');
  const nextHallEl = document.getElementById('next-hall');
  const rattleEl = document.getElementById('rattle');
  const storyEl = document.getElementById('story');
  const diagnosticsEl = document.getElementById('diagnostics');
  const labToggleEl = document.getElementById('lab-toggle');
  const pauseEl = document.getElementById('pause');
  const throwEl = document.getElementById('throw');

  let throwPointerHeld = false;
  let throwKeyHeld = false;

  const sync = (): void => {
    const started = body.dataset.started === 'true';
    const statusText = statusEl?.textContent ?? '';
    const nextVisible = Boolean(nextHallEl && !nextHallEl.hidden);
    const pauseLabel = pauseEl?.textContent ?? '';

    const state = classifyRoomState(started, statusText, nextVisible, pauseLabel);
    if (body.dataset.roomState !== state) {
      body.dataset.roomState = state;
    }

    if (state !== 'running') {
      throwPointerHeld = false;
      throwKeyHeld = false;
    }

    const hasStory = Boolean(storyEl && storyEl.textContent && storyEl.textContent.trim().length > 0);
    const hasStoryAttr = hasStory ? 'true' : 'false';
    if (body.dataset.hasStory !== hasStoryAttr) {
      body.dataset.hasStory = hasStoryAttr;
    }

    const rattleVisible = Boolean(rattleEl && !rattleEl.hidden);
    const rattleAttr = rattleVisible ? 'true' : 'false';
    if (body.dataset.rattleActive !== rattleAttr) {
      body.dataset.rattleActive = rattleAttr;
    }

    const nextAttr = nextVisible ? 'true' : 'false';
    if (body.dataset.nextVisible !== nextAttr) {
      body.dataset.nextVisible = nextAttr;
    }

    const labOpen = Boolean(diagnosticsEl && !diagnosticsEl.hidden);
    const labAttr = labOpen ? 'true' : 'false';
    if (body.dataset.labOpen !== labAttr) {
      body.dataset.labOpen = labAttr;
    }
    if (labToggleEl) {
      const expanded = labOpen ? 'true' : 'false';
      if (labToggleEl.getAttribute('aria-expanded') !== expanded) {
        labToggleEl.setAttribute('aria-expanded', expanded);
      }
    }

    let invKind = 'empty';
    if (inventoryEl) {
      invKind = classifyInventory(inventoryEl.textContent ?? '');
      if (inventoryEl.dataset.kind !== invKind) {
        inventoryEl.dataset.kind = invKind;
      }
    }

    if (throwEl) {
      const canThrow = invKind === 'stone' || invKind === 'handbell';
      const aiming = state === 'running' && canThrow && (throwPointerHeld || throwKeyHeld);
      const aimingAttr = aiming ? 'true' : 'false';
      if (throwEl.dataset.aiming !== aimingAttr) {
        throwEl.dataset.aiming = aimingAttr;
      }
    }
  };

  if (throwEl) {
    throwEl.addEventListener('pointerdown', () => {
      if (body.dataset.roomState === 'running') {
        throwPointerHeld = true;
        sync();
      }
    });
    for (const evt of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      throwEl.addEventListener(evt, () => {
        throwPointerHeld = false;
        sync();
      });
    }
  }

  window.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    if (body.dataset.roomState === 'running' && isThrowKey(event.code)) {
      throwKeyHeld = true;
      sync();
    }
  });

  window.addEventListener('keyup', (event) => {
    if (isThrowKey(event.code)) {
      throwKeyHeld = false;
      sync();
    }
  });

  window.addEventListener('blur', () => {
    throwPointerHeld = false;
    throwKeyHeld = false;
    sync();
  });

  sync();

  const observer = new MutationObserver(() => {
    sync();
  });

  observer.observe(body, {
    attributes: true,
    attributeFilter: ['data-started'],
  });

  for (const el of [statusEl, inventoryEl, nextHallEl, rattleEl, storyEl, diagnosticsEl, pauseEl]) {
    if (el) {
      observer.observe(el, {
        attributes: true,
        childList: true,
        characterData: true,
        subtree: true,
      });
    }
  }
}

initRoomChrome();
