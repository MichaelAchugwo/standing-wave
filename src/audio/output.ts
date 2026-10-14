import { FieldRenderer } from './field-renderer';
import type { SensorBlock } from '../acoustics/sensors';
import { AudioFlow } from './flow';

// The class is self-contained; the same compiled function is exercised by unit
// tests and embedded in a local Blob module. No CDN, SAB or isolation required.
const worklet = () => `const FieldRenderer=${FieldRenderer.toString()};
class FieldOutput extends AudioWorkletProcessor {
 constructor(){super();this.renderer=new FieldRenderer(sampleRate);this.clock=0;this.ready=false;this.port.onmessage=({data})=>{try{
  if(data.kind==='reset'){this.renderer.reset(data.firstStep);this.ready=true;}
  else if(data.kind==='samples')this.renderer.push(data.firstStep,new Float32Array(data.buffer));
 }catch(error){this.port.postMessage({error:String(error),stats:this.renderer.stats()});}};}
 process(inputs,outputs){const channels=outputs[0];if(channels.length>=2)this.renderer.render(channels[0],channels[1]);
 if(this.ready){this.ready=false;this.port.postMessage({ready:true});}
 if(++this.clock%32===0)this.port.postMessage(this.renderer.stats());return true;}
}registerProcessor('standing-wave-field',FieldOutput);`;

export class FieldAudio {
  private flow: AudioFlow | undefined;
  private blockedSince: number | undefined;
  private context: AudioContext | undefined;
  private node: AudioWorkletNode | undefined;
  private master: GainNode | undefined;
  private starting: Promise<void> | undefined;
  private stats: ReturnType<FieldRenderer['stats']> | undefined;
  private failure: string | undefined;
  private sent = 0;
  private moduleReady: Promise<void> | undefined;
  private volume = 0.65;
  private localFeedback = true;
  /** Playback preferences never change field samples, sensor delivery or AI. */
  setPreferences(volume: number, localFeedback: boolean) {
    if (!Number.isFinite(volume) || volume < 0 || volume > 1 || typeof localFeedback !== 'boolean') throw new Error('Invalid audio preferences.');
    this.volume = volume; this.localFeedback = localFeedback;
    if (this.master && this.context) {
      const now = this.context.currentTime, gain = this.master.gain;
      const current = gain.value;
      gain.cancelScheduledValues(now); gain.setValueAtTime(current, now);
      gain.linearRampToValueAtTime(volume, now + 0.02);
    }
  }
  /** Called synchronously inside the trusted Start/Resume handler. */
  start(firstStep: number): Promise<void> {
    if (!this.context) {
      this.context = new AudioContext({ latencyHint: 'interactive' });
    }
    const context = this.context;
    // Resume before the first await, while gesture activation still exists.
    const resumed = context.resume();
    if (!this.moduleReady) {
      const url = URL.createObjectURL(new Blob([worklet()], { type: 'text/javascript' }));
      this.moduleReady = context.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url));
    }
    this.starting = (async () => {
      await this.moduleReady;
      // A fresh processor avoids retaining a stalled render graph after mobile
      // suspension. No simulation runs until its first render acknowledges reset.
      this.node?.disconnect(); this.node?.port.close(); this.master?.disconnect();
      this.stats = undefined;
      this.flow = new AudioFlow(firstStep, FieldRenderer.capacity); this.blockedSince = undefined;
      const node = new AudioWorkletNode(context, 'standing-wave-field', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] });
      this.node = node;
      const ready = new Promise<void>((resolve, reject) => {
        const timeout = window.setTimeout(() => reject(new Error('Audio rendering did not resume.')), 5000);
        node.onprocessorerror = () => { if (this.node !== node) return; this.failure = 'Audio processor failed.'; clearTimeout(timeout); reject(new Error(this.failure)); };
        node.port.onmessage = ({ data }) => {
          if (this.node !== node) return;
          if (data.error) { this.stats = data.stats; this.failure = data.error; clearTimeout(timeout); reject(new Error(this.failure)); }
          else if (data.ready) { clearTimeout(timeout); resolve(); }
          else {
            this.stats = data;
            try { this.flow?.acknowledge(data.expected, data.queued); }
            catch (error) { this.failure = String(error); }
          }
        };
      });
      this.master = context.createGain(); this.master.gain.value = this.volume;
      node.connect(this.master); this.master.connect(context.destination);
      node.port.postMessage({ kind: 'reset', firstStep });
      await Promise.all([resumed, ready]);
      if (this.node === node) this.failure = undefined;
    })();
    return this.starting!;
  }
  push(block: SensorBlock) {
    if (this.failure) throw new Error(this.failure);
    if (!this.node || block.sensorCount < 2 || block.count !== 14) throw new Error('Audio is not ready for ear samples.');
    const stereo = new Float32Array(28);
    for (let i = 0; i < 14; i++) { stereo[i * 2] = block.pressure[i * block.sensorCount]!; stereo[i * 2 + 1] = block.pressure[i * block.sensorCount + 1]!; }
    this.flow!.submit(block.firstStep);
    this.node.port.postMessage({ kind: 'samples', firstStep: block.firstStep, buffer: stereo.buffer }, [stereo.buffer]); this.sent++;
  }
  /** Backpressure delays a whole tick before any physics/input is consumed.
   * It never drops, reorders or resamples field blocks to conceal slow output. */
  canAcceptBlock() {
    if (this.failure) throw new Error(this.failure);
    if (!this.flow) throw new Error('Audio is not ready.');
    if (this.flow.available) { this.blockedSince = undefined; return true; }
    this.blockedSince ??= performance.now();
    if (performance.now() - this.blockedSince > 5000) throw new Error('Audio output stopped consuming samples.');
    return false;
  }
  /** Local action feedback only; remote/impact sounds use the field alone. */
  foley(kind: 'clap' | 'foot', sourceGain = 1) {
    if (!Number.isFinite(sourceGain) || sourceGain < 0 || sourceGain > 1) throw new Error('Invalid local feedback gain.');
    if (sourceGain === 0) return;
    if (!this.localFeedback || !this.context || !this.master || this.context.state !== 'running') return;
    const oscillator = this.context.createOscillator(), gain = this.context.createGain(), now = this.context.currentTime;
    oscillator.type = 'triangle'; oscillator.frequency.setValueAtTime(kind === 'clap' ? 1300 : 170, now);
    oscillator.frequency.exponentialRampToValueAtTime(70, now + 0.045);
    gain.gain.setValueAtTime((kind === 'clap' ? 0.08 : 0.015) * sourceGain, now); gain.gain.exponentialRampToValueAtTime(0.0001 * sourceGain, now + 0.06);
    oscillator.connect(gain); gain.connect(this.master); oscillator.start(now); oscillator.stop(now + 0.065);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  }
  pause() { if (this.context) void this.context.suspend().catch((error: unknown) => { this.failure = String(error); }); }
  snapshot() { return { state: this.context?.state ?? 'uninitialized', sampleRate: this.context?.sampleRate, currentTime: this.context?.currentTime, sent: this.sent, pending: this.flow?.pending, backpressure: this.flow ? !this.flow.available : false, stats: this.stats, failure: this.failure, preferences: { volume: this.volume, localFeedback: this.localFeedback }, gain: this.master?.gain.value }; }
  async destroy() { await this.context?.close(); this.node = undefined; this.context = undefined; this.starting = undefined; this.moduleReady = undefined; this.failure = undefined; this.flow = undefined; this.blockedSince = undefined; }
}
