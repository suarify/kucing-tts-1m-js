// Kucing TTS 1M: Malay text -> phonemes + prosody contours -> sub-1 MB ONNX graph -> 24 kHz audio.
// One multi-voice repo (Suarify/kucing-tts-1m): voices/<voice>/onnx/model_quantized.onnx,
// with per-token speed/f0_scale/energy inputs and optional recorded event clips.
//
//   import { Kucing } from '@suarify/kucing-tts-1m';
//   const tts = await Kucing.load({ voice: 'elena' });   // WASM in browsers, CPU in Node
//   const { audio, sampleRate } = await tts.speak('[gembira] Selamat pagi!');
import { normalize } from './g2p/ms_norm.js';
import { chunk } from './g2p/ms_g2p.js';
import { createG2P, G2P_OPTIONS } from './g2p/index.js';
import { styles as PROSODY_STYLES, events as PROSODY_EVENTS, segments, contour } from './prosody.js';

export const SAMPLE_RATE = 24000;
export const REPO_ID = 'Suarify/kucing-tts-1m';
export const DEFAULT_MODEL = REPO_ID;
export const DEFAULT_VOICE_BASE = 'elena';
export const EXP_REPO = REPO_ID;   // 8 MB package compat: expression lives in this one repo/graph
// Compatibility with the 8 MB package: style/event names only (values are prosody tuples in 1M).
export const EXP_STYLES = Object.freeze({ ...PROSODY_STYLES, bingung: PROSODY_STYLES.keliru });
export const EXP_EVENTS = Object.freeze([...PROSODY_EVENTS]);
const MAX_PHONEMES = 400;                       // trained on single sentences of at most 400 phonemes
export const FIRST_MAX = 60;                    // streaming: first piece at most this many phonemes, sound starts early
export const LATER_MAX = 160;                   // streaming: every later piece at most this many phonemes
export { G2P_OPTIONS };

export function splitSentences(text) {
  return text.split(/(?<=[.!?…])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
}

let ortPromise;
async function loadOrt(inNode) {
  if (!ortPromise) ortPromise = (async () => {
    const ort = inNode ? await import('onnxruntime-node') : await import('onnxruntime-web');
    if (!inNode) {
      // No-build pages load the bundle from a CDN; point WASM binaries at the matching dist folder.
      try { if (ort.env?.wasm) ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.21.0/dist/'; } catch (e) { /* bundled setups keep their own paths */ }
    }
    return ort;
  })();
  return ortPromise;
}

async function fetchBytes(url, progressCallback, fileLabel) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load ${fileLabel}: ${res.status} ${res.statusText}`);
  const total = Number(res.headers.get('content-length')) || 0;
  if (!res.body || !total || !progressCallback) return new Uint8Array(await res.arrayBuffer());
  const reader = res.body.getReader(), chunks = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value); received += value.length;
    progressCallback({ status: 'progress', file: fileLabel, progress: Math.min(100, received / total * 100) });
  }
  const out = new Uint8Array(received);
  let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

// Decode a mono 24 kHz PCM16 WAV event clip (ported from the model repo engine).
export function decodeEvent(buffer) {
  const bytes = buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const name = (i) => String.fromCharCode(...bytes.subarray(i, i + 4));
  if (name(0) !== 'RIFF' || name(8) !== 'WAVE') throw new Error('Invalid WAV clip');
  let valid = false;
  for (let i = 12; i + 8 <= bytes.length;) {
    const size = view.getUint32(i + 4, true), a = i + 8;
    if (a + size > bytes.length) throw new Error('Truncated WAV');
    if (name(i) === 'fmt ' && size >= 16)
      valid = view.getUint16(a, true) === 1 && view.getUint16(a + 2, true) === 1 && view.getUint32(a + 4, true) === SAMPLE_RATE && view.getUint16(a + 14, true) === 16;
    if (name(i) === 'data' && valid && size > 0 && size % 2 === 0) {
      const data = new Float32Array(size / 2);
      for (let j = 0; j < data.length; j++) data[j] = view.getInt16(a + 2 * j, true) / 32768;
      return data;
    }
    i = a + size + (size % 2);
  }
  throw new Error('Expected mono 24 kHz PCM16');
}

export class Kucing {
  constructor(session, g2p, device, ort, opts = {}) {
    this.session = session;
    this.model = session;              // compat: some demos read tts.model
    this.g2p = g2p;
    this.device = device;
    this.ort = ort;
    this.tf = { Tensor: ort.Tensor };
    this.voice = opts.voice || DEFAULT_VOICE_BASE;
    this.repo = opts.repo || REPO_ID;
    this.local = !!opts.local;
    this.modelRoot = opts.modelRoot || null;
    this.expressive = true;           // every 1M graph takes prosody contours
    this.eventCache = new Map();
  }

  // voice: base voice key (an `_expression` suffix is ignored; expression is via [style] tags).
  // model: HF repo id with voices/<voice>/onnx layout, or a direct .onnx URL/path.
  // device: 'auto' (1M graphs use WASM in browsers; the compact Conv decoder is
  // rejected by current onnxruntime-web WebGPU), 'webgpu', 'wasm' or 'cpu' (Node).
  static async load({ model = DEFAULT_MODEL, voice = DEFAULT_VOICE_BASE, g2p, device = 'auto', local = false, modelRoot, sessionOptions, progressCallback } = {}) {
    const inNode = typeof window === 'undefined';
    const baseVoice = String(voice || DEFAULT_VOICE_BASE).replace(/_expression$/, '');
    const ort = await loadOrt(inNode);
    const rules = g2p || createG2P(G2P_OPTIONS);
    const isDirect = typeof model === 'string' && model.endsWith('.onnx');
    const repo = isDirect ? REPO_ID : String(model);
    const modelUrl = isDirect ? model
      : local ? null
      : `https://huggingface.co/${repo}/resolve/main/voices/${baseVoice}/onnx/model_quantized.onnx`;

    const providersFor = (d) => {
      if (inNode || d === 'cpu') return ['cpu'];
      if (d === 'webgpu') return ['webgpu'];
      return ['wasm'];   // 'auto' and 'wasm' both stay on WASM for 1M (see above)
    };
    const tries = device !== 'auto' ? [device] : inNode ? ['cpu'] : ['wasm'];
    let lastErr;
    for (const d of tries) {
      try {
        let bytes;
        if (isDirect && !/^https?:\/\//.test(model)) {
          bytes = new Uint8Array(await (await import('node:fs/promises')).readFile(model));
        } else if (local) {
          const rel = `voices/${baseVoice}/onnx/model_quantized.onnx`;
          if (inNode) {
            const fs = await import('node:fs/promises');
            bytes = new Uint8Array(await fs.readFile(`${modelRoot}/${rel}`));
          } else {
            bytes = await fetchBytes(new URL(rel, modelRoot || './').href, progressCallback, rel);
          }
        } else {
          bytes = await fetchBytes(modelUrl, progressCallback, modelUrl.split('/').pop());
        }
        const session = await ort.InferenceSession.create(bytes, {
          executionProviders: providersFor(d),
          ...(sessionOptions || {}),
        });
        const inst = new Kucing(session, rules, d, ort, { voice: baseVoice, repo, local, modelRoot });
        await inst.speak('Selamat pagi.');   // warm-up: surfaces unsupported operators / bad assets now
        return inst;
      } catch (e) { lastErr = e; console.warn(`Kucing: device ${d} failed`, e); }
    }
    throw lastErr;
  }

  // Alias matching the model repo examples.
  static from_pretrained(model = DEFAULT_MODEL, options = {}) {
    return this.load({ ...options, model });
  }

  phonemize(text) {
    const out = [];
    for (const sent of splitSentences(normalize(text))) {
      const ph = this.g2p.phonemize(sent);
      if (!/\p{L}/u.test(ph)) continue;
      out.push(...(ph.length <= MAX_PHONEMES ? [ph] : chunk(ph, MAX_PHONEMES)));
    }
    return out;
  }

  ids(phonemes) { return this.g2p.tokens(phonemes); }

  async loadEvent(tag) {
    if (!EXP_EVENTS.includes(tag)) throw new Error('Unknown event: ' + tag);
    if (!this.eventCache.has(tag)) {
      const name = `${tag}.wav`;
      let buffer;
      if (this.local && typeof window === 'undefined') {
        const fs = await import('node:fs/promises');
        buffer = await fs.readFile(`${this.modelRoot}/voices/${this.voice}/events/${name}`);
      } else if (this.local) {
        buffer = await (await fetch(new URL(`voices/${this.voice}/events/${name}`, this.modelRoot || './'))).arrayBuffer();
      } else {
        buffer = await (await fetch(`https://huggingface.co/${this.repo}/resolve/main/voices/${this.voice}/events/${name}`)).arrayBuffer();
      }
      this.eventCache.set(tag, decodeEvent(buffer));
    }
    return this.eventCache.get(tag).slice();
  }

  async synthPiece(piece, { speed = 1.0, amount = 1 } = {}) {
    const { tempo, pitch, energy } = contour(piece, {
      speed: Math.min(1.25, Math.max(0.7, speed)),
      amount: Math.min(1.4, Math.max(0, amount)),
    });
    const T = piece.ids.length;
    const f = (x) => new this.ort.Tensor('float32', x, [T]);
    const input_ids = new this.ort.Tensor('int64', BigInt64Array.from(piece.ids, BigInt), [1, T]);
    const out = await this.session.run({ input_ids, speed: f(tempo), f0_scale: f(pitch), energy: f(energy) });
    const wave = out.waveform;
    if (!wave || !wave.data.length) throw new Error('Empty model output');
    const samples = new Float32Array(wave.data);
    if (!samples.every(Number.isFinite)) throw new Error('Non-finite samples');
    return samples;
  }

  // Compatibility synth by phoneme string (style = initial prosody style name).
  async synth(phonemes, speed = 1.0, style = null, amount = 1) {
    const text = String(phonemes);
    const phones = Array.from(text).filter((c) => Object.hasOwn(this.g2p.vocab, c));
    const piece = { style: style || 'neutral', phones, ids: this.ids(text), question: /\?\s*$/.test(text) };
    return this.synthPiece(piece, { speed, amount });
  }

  static splitCommas(phonemes, firstLimit, laterLimit) {
    const out = [];
    let rest = phonemes.trim();
    let first = true;
    for (;;) {
      const limit = first ? firstLimit : laterLimit;
      if (rest.length <= limit) { out.push(rest); return out; }
      const cut = rest.lastIndexOf(',', limit);
      if (cut < 0) { out.push(rest); return out; }
      out.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut + 1).trim();
      first = false;
      if (!rest) return out;
    }
  }

  pieces(text, firstMax = FIRST_MAX) {
    const out = [];
    for (const ph of this.phonemize(text)) out.push(...Kucing.splitCommas(ph, firstMax, LATER_MAX));
    return out;
  }

  // Split a prosody segment at commas so streaming can start early (60 then 160 phonemes).
  splitPiece(piece, firstLimit, laterLimit) {
    if (piece.event) return [piece];
    const ph = piece.phones.join('');
    if (ph.length <= firstLimit) return [piece];
    const subs = Kucing.splitCommas(ph, firstLimit, laterLimit);
    return subs.map((s, i) => ({
      style: piece.style,
      phones: Array.from(s).filter((c) => Object.hasOwn(this.g2p.vocab, c)),
      ids: this.g2p.tokens(s),
      question: i === subs.length - 1 ? piece.question : false,
    }));
  }

  async *stream(text, { speed = 1.0, amount = 1, pause = 0.12, firstMax = FIRST_MAX, style = null } = {}) {
    const frontend = { g: this.g2p, normalize, chunk };
    const all = segments(text, frontend, style || 'neutral');
    const generated = [];
    for (const piece of all) generated.push(...this.splitPiece(piece, firstMax, LATER_MAX));
    const gapLen = Math.round(pause * SAMPLE_RATE);
    let emitted = false;
    let prevEvent = false;
    for (const piece of generated) {
      let samples;
      if (piece.event) {
        samples = await this.loadEvent(piece.event);
      } else {
        samples = await this.synthPiece(piece, { speed, amount });
      }
      // Short fades for splice boundaries (model repo engine).
      const fade = Math.min(96, Math.floor(samples.length / 2));
      for (let j = 0; j < fade; j++) {
        const k = Math.sin(Math.PI * 0.5 * j / fade) ** 2;
        samples[j] *= k; samples[samples.length - 1 - j] *= k;
      }
      if (emitted) yield new Float32Array(piece.event || prevEvent ? Math.min(gapLen, 1200) : Math.min(gapLen, 2160));
      yield samples;
      emitted = true;
      prevEvent = !!piece.event;
    }
  }

  async speak(text, opts = {}) {
    const parts = [];
    let total = 0;
    for await (const y of this.stream(text, opts)) { parts.push(y); total += y.length; }
    const audio = new Float32Array(total);
    let o = 0;
    for (const p of parts) { audio.set(p, o); o += p.length; }
    return { audio, sampleRate: SAMPLE_RATE };
  }
}

// Aliases kept for compatibility with the shared Kecil engine and the 8 MB package.
export const KecilTTS = Kucing;
export const KucingTTS = Kucing;
