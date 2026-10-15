import { detectCapabilities } from './platform/capabilities';
import type { BackendPreference } from './platform/capabilities';
import { strings } from './ui/strings';
import { continueChapter, readProgress } from './game/progress';
import './ui/style.css';
import { startOffline } from './platform/offline';

const root = document.querySelector<HTMLDivElement>('#app');
if (!root) throw new Error('Missing application root');

// Structure is static; every visible string comes from the audited catalog.
root.innerHTML = `<main class="threshold">
  <div class="architecture" aria-hidden="true">
    <div class="echo-rings"></div>
    <div class="arch"><div class="vault-ribs"></div><div class="bell-silhouette"></div></div>
    <div class="steps"></div>
    <div class="tide"></div>
  </div>
  <header class="threshold-header"><span class="sigil" aria-hidden="true">⌁</span><p id="eyebrow"></p></header>
  <section class="invitation" aria-labelledby="title">
    <p class="chapter" id="chapter"></p><h1 id="title"></h1>
    <p class="tagline" id="tagline"></p><p class="introduction" id="introduction"></p>
    <div class="entry">
      <div class="readiness-card">
        <div class="readiness-actions">
          <button id="check" type="button"></button>
          <p id="status" role="status" aria-live="polite"></p>
        </div>
        <p id="help"></p>
      </div>
      <div class="entry-links"><a id="continue" hidden></a><a id="begin" href="./room.html?chapter=1" hidden></a></div>
      <p id="progress-note"></p>
    </div>
  </section>
  <p id="offline-note" role="status"></p><footer><span id="footer"></span><span id="development"></span></footer>
</main>`;

function label(id: string, text: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element: ${id}`);
  element.textContent = text;
  return element;
}

for (const key of ['eyebrow', 'chapter', 'title', 'tagline', 'introduction', 'footer', 'development'] as const) {
  label(key, strings[key]);
}
const button = label('check', strings.check) as HTMLButtonElement;
const begin = label('begin', strings.begin) as HTMLAnchorElement;
const resume = label('continue', strings.continue) as HTMLAnchorElement;
const requested = new URLSearchParams(location.search).get('backend');
const backend: BackendPreference = requested === 'webgpu' || requested === 'webgl2' || requested === 'none' ? requested : 'auto';
let available = false;
function progressMenu() {
  const saved = readProgress();
  resume.hidden = !available || !saved.progress;
  if (saved.progress) resume.href = `./room.html?chapter=${continueChapter(saved.progress)}${backend === 'webgl2' || backend === 'webgpu' ? '&backend=' + backend : ''}`;
  label('progress-note', saved.status === 'ready' ? strings.continueHelp : saved.status === 'empty' ? ''
    : saved.status === 'invalid' ? strings.progressInvalid : saved.status === 'newer' ? strings.progressNewer : strings.progressUnavailable);
}

async function check(): Promise<void> {
  button.disabled = true;
  available = false; begin.hidden = true; progressMenu();
  label('status', strings.checking);
  label('help', '');
  document.documentElement.dataset.state = 'checking';
  try {
    const report = await detectCapabilities({ backend });
    document.documentElement.dataset.capabilities = JSON.stringify(report);
    const selected = report.attempts.find((attempt) => attempt.backend === report.backend && attempt.available);
    label('status', report.available ? (selected?.software === true ? strings.software : strings.ready) : strings.unsupported);
    label('help', report.available ? strings.readyHelp : strings.unsupportedHelp);
    begin.hidden = !report.available;
    available = report.available;
    begin.href = `./room.html?chapter=1${backend === 'webgl2' || backend === 'webgpu' ? '&backend=' + backend : ''}`;
    document.documentElement.dataset.state = report.available ? 'ready' : 'unsupported';
  } catch {
    label('status', strings.unsupported);
    label('help', strings.unsupportedHelp);
    document.documentElement.dataset.state = 'unsupported';
  } finally {
    progressMenu();
    button.disabled = false;
  }
}

button.addEventListener('click', () => { void check(); });
window.addEventListener('storage', progressMenu);
window.addEventListener('pageshow', progressMenu);
void check();
startOffline(document.getElementById('offline-note')!);
