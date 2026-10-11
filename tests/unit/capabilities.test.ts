import { afterEach, describe, expect, it, vi } from 'vitest';
import { detectCapabilities } from '../../src/platform/capabilities';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('capability selection and unavailable environments', () => {
  it('explicit none does not touch browser APIs', async () => {
    const getContext = vi.fn(() => { throw new Error('Must not inspect graphics.'); });
    vi.stubGlobal('navigator', { get gpu() { return getContext(); } });
    vi.stubGlobal('document', { createElement: getContext });
    expect(await detectCapabilities({ backend: 'none' })).toEqual({
      requestedBackend: 'none', backend: 'none', available: false, attempts: [],
    });
    expect(getContext).not.toHaveBeenCalled();
  });

  it('auto reports both unavailable paths without claiming a numerical pass', async () => {
    vi.stubGlobal('isSecureContext', true);
    vi.stubGlobal('navigator', {});
    vi.stubGlobal('document', undefined);
    const report = await detectCapabilities();
    expect(report.backend).toBe('none');
    expect(report.available).toBe(false);
    expect(report.attempts.map(({ backend, reason }) => ({ backend, reason }))).toEqual([
      { backend: 'webgpu', reason: 'api-unavailable' },
      { backend: 'webgl2', reason: 'api-unavailable' },
    ]);
    expect(report.attempts.every((attempt) => attempt.numericalValues === undefined)).toBe(true);
  });

  it('forced WebGPU does not silently attempt WebGL2 when the adapter is null', async () => {
    const createElement = vi.fn();
    vi.stubGlobal('isSecureContext', true);
    vi.stubGlobal('navigator', { gpu: { requestAdapter: vi.fn().mockResolvedValue(null) } });
    vi.stubGlobal('document', { createElement });
    const report = await detectCapabilities({ backend: 'webgpu' });
    expect(report.attempts).toHaveLength(1);
    expect(report.attempts[0]?.reason).toBe('no-adapter');
    expect(createElement).not.toHaveBeenCalled();
  });

  it('forced WebGL2 does not request a WebGPU adapter', async () => {
    const requestAdapter = vi.fn();
    vi.stubGlobal('navigator', { gpu: { requestAdapter } });
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    const report = await detectCapabilities({ backend: 'webgl2' });
    expect(report.attempts).toHaveLength(1);
    expect(report.attempts[0]?.backend).toBe('webgl2');
    expect(report.available).toBe(false);
    expect(requestAdapter).not.toHaveBeenCalled();
  });

  it('explains an insecure context without requesting an adapter', async () => {
    const requestAdapter = vi.fn();
    vi.stubGlobal('isSecureContext', false);
    vi.stubGlobal('navigator', { gpu: { requestAdapter } });
    const report = await detectCapabilities({ backend: 'webgpu' });
    expect(report.attempts[0]?.reason).toBe('insecure-context');
    expect(requestAdapter).not.toHaveBeenCalled();
  });
});

describe('resource ownership on failed capability probes', () => {
  it('times out an adapter request so the startup screen cannot wait indefinitely', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('isSecureContext', true);
    vi.stubGlobal('navigator', { gpu: { requestAdapter: () => new Promise(() => undefined) } });
    const pending = detectCapabilities({ backend: 'webgpu' });
    await vi.advanceTimersByTimeAsync(5_001);
    expect((await pending).attempts[0]?.reason).toBe('timeout');
  });

  it('destroys a late device after its request has already timed out', async () => {
    vi.useFakeTimers();
    const destroy = vi.fn();
    let resolveDevice: ((device: { destroy: typeof destroy }) => void) | undefined;
    const requestDevice = () => new Promise<{ destroy: typeof destroy }>((resolve) => { resolveDevice = resolve; });
    vi.stubGlobal('isSecureContext', true);
    vi.stubGlobal('navigator', {
      gpu: { requestAdapter: async () => ({ info: { vendor: 'google', architecture: 'swiftshader', isFallbackAdapter: true }, requestDevice }) },
    });
    const pending = detectCapabilities({ backend: 'webgpu' });
    await vi.advanceTimersByTimeAsync(5_001);
    const report = await pending;
    expect(report.attempts[0]?.reason).toBe('timeout');
    expect(report.attempts[0]?.software).toBe(true);
    expect(report.available).toBe(false);
    expect(resolveDevice).toBeTypeOf('function');
    resolveDevice?.({ destroy });
    await Promise.resolve();
    expect(destroy).toHaveBeenCalledOnce();
  });

  it('releases a WebGL2 context when floating point attachments are unsupported', async () => {
    const loseContext = vi.fn();
    const context = {
      VENDOR: 1,
      RENDERER: 2,
      getParameter: (parameter: number) => parameter === 1 ? 'Microsoft' : 'Microsoft Basic Render Driver',
      getExtension: (extension: string) => extension === 'WEBGL_lose_context' ? { loseContext } : null,
    };
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
    const report = await detectCapabilities({ backend: 'webgl2' });
    expect(report.attempts[0]?.reason).toBe('missing-extension');
    expect(report.attempts[0]?.software).toBe(true);
    expect(loseContext).toHaveBeenCalledOnce();
  });
});
