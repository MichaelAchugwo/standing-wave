import { strings } from '../ui/strings';

/** Optional persistence must never hold up capability detection or play. */
export function startOffline(status: HTMLElement): void {
  if (!import.meta.env.PROD || import.meta.env.VITE_OFFLINE_ENABLED !== true) return;
  const show = (state: 'saving' | 'ready' | 'unavailable' | 'update') => {
    status.dataset.offline = state;
    status.textContent = strings[{ saving: 'offlineSaving', ready: 'offlineReady', unavailable: 'offlineUnavailable', update: 'offlineUpdate' }[state] as 'offlineSaving' | 'offlineReady' | 'offlineUnavailable' | 'offlineUpdate'];
  };
  show('saving');
  void (async () => {
    try {
      const service = navigator.serviceWorker;
      if (!service || !window.isSecureContext) { show('unavailable'); return; }
      const registration = await service.register(new URL('./sw.js', location.href), { scope: './', updateViaCache: 'none' });
      let request = 0;
      const refresh = () => {
        const current = ++request;
        const report = (state: 'ready' | 'unavailable' | 'update') => { if (current === request) show(state); };
        const worker = registration.active;
        if (!worker) { if (!registration.installing && !registration.waiting) report('unavailable'); return; }
        const channel = new MessageChannel();
        const timeout = window.setTimeout(() => { channel.port1.close(); report('unavailable'); }, 5000);
        channel.port1.onmessage = (event: MessageEvent<unknown>) => {
          clearTimeout(timeout); channel.port1.close();
          const ready = typeof event.data === 'object' && event.data !== null && 'ready' in event.data && event.data.ready === true;
          report(ready ? registration.waiting ? 'update' : 'ready' : 'unavailable');
        };
        try { worker.postMessage('offline-status', [channel.port2]); } catch { clearTimeout(timeout); channel.port1.close(); report('unavailable'); }
      };
      const track = () => { registration.installing?.addEventListener('statechange', refresh); refresh(); };
      registration.addEventListener('updatefound', track);
      service.addEventListener('controllerchange', refresh);
      window.addEventListener('pageshow', refresh);
      track();
    } catch { show('unavailable'); }
  })();
}
