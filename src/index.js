// @suarify/kucing-tts-1m — Malay text-to-speech for browsers and Node.js.
// Runs the small ONNX models from https://huggingface.co/Suarify locally:
// nothing is sent to a server and no API key is needed.
import {
  Kucing,
  KecilTTS,
  DEFAULT_MODEL,
  EXP_REPO,
  EXP_STYLES,
  EXP_EVENTS,
  SAMPLE_RATE,
  FIRST_MAX,
  LATER_MAX,
  G2P_OPTIONS,
  splitSentences,
} from './tts.js';
import { encodeWav, concatFloat32 } from './wav.js';
import { applyEffects } from './effects.js';
import { runtimeInfo, checkOnnxRuntime } from './runtime.js';

export {
  Kucing,
  KecilTTS,
  DEFAULT_MODEL,
  EXP_REPO,
  EXP_STYLES,
  EXP_EVENTS,
  SAMPLE_RATE,
  FIRST_MAX,
  LATER_MAX,
  G2P_OPTIONS,
  splitSentences,
  encodeWav,
  concatFloat32,
};
export { G2P, normalize, chunk, createG2P } from './g2p/index.js';
export { runtimeInfo, checkOnnxRuntime } from './runtime.js';
export {
  FX_PARAMETERS,
  FX_DEFAULTS,
  FX_PRESETS,
  applyEffects,
  listFxParameters,
  listFxPresets,
} from './effects.js';

// Kucing TTS 1M voices. One multi-voice repo; expression is prosody tags, not separate models.
export const VOICE_VERSIONS = Object.freeze({
  seri: Object.freeze([{ id: 'Suarify/kucing-tts-1m', label: '1M (Seri)' }]),
  seri_expression: Object.freeze([{ id: 'Suarify/kucing-tts-1m', label: '1M (Seri Expression)' }]),
  arif: Object.freeze([{ id: 'Suarify/kucing-tts-1m', label: '1M (Arif)' }]),
  arif_expression: Object.freeze([{ id: 'Suarify/kucing-tts-1m', label: '1M (Arif Expression)' }]),
  gita: Object.freeze([{ id: 'Suarify/kucing-tts-1m', label: '1M (Gita)' }]),
  gita_expression: Object.freeze([{ id: 'Suarify/kucing-tts-1m', label: '1M (Gita Expression)' }]),
  danial: Object.freeze([{ id: 'Suarify/kucing-tts-1m', label: '1M (Danial)' }]),
  danial_expression: Object.freeze([{ id: 'Suarify/kucing-tts-1m', label: '1M (Danial Expression)' }]),
  elena: Object.freeze([{ id: 'Suarify/kucing-tts-1m', label: '1M (Elena)' }]),
  elena_expression: Object.freeze([{ id: 'Suarify/kucing-tts-1m', label: '1M (Elena Expression)' }]),
  omar: Object.freeze([{ id: 'Suarify/kucing-tts-1m', label: '1M (Omar)' }]),
  omar_expression: Object.freeze([{ id: 'Suarify/kucing-tts-1m', label: '1M (Omar Expression)' }]),
  eda: Object.freeze([{ id: 'Suarify/kucing-tts-1m', label: '1M (Eda)' }]),
  eda_expression: Object.freeze([{ id: 'Suarify/kucing-tts-1m', label: '1M (Eda Expression)' }]),
  gary: Object.freeze([{ id: 'Suarify/kucing-tts-1m', label: '1M (Gary)' }]),
  gary_expression: Object.freeze([{ id: 'Suarify/kucing-tts-1m', label: '1M (Gary Expression)' }]),
});

const voiceInfo = (key, name, gender, sub, card, note, expressive = false) => Object.freeze({
  name, gender, sub, card, note, expressive, model: VOICE_VERSIONS[key][0].id,
});

export const VOICES = Object.freeze({
  seri: voiceInfo('seri', 'Seri', 'female', 'soft female voice, clear and bright', 'https://huggingface.co/Suarify/kucing-tts-1m', '1M voice (under 1 MB), derived from the 0.2 series.', false),
  seri_expression: voiceInfo('seri_expression', 'Seri Expression', 'expressive', 'same 1M graph; prosody tags [style]', 'https://huggingface.co/Suarify/kucing-tts-1m', 'Same 1M graph as Seri; expression comes from [style] tags and event clips in the text.', true),
  arif: voiceInfo('arif', 'Arif', 'male', 'male voice, natural male pitch', 'https://huggingface.co/Suarify/kucing-tts-1m', '1M voice (under 1 MB), derived from the 0.2 series.', false),
  arif_expression: voiceInfo('arif_expression', 'Arif Expression', 'expressive', 'same 1M graph; prosody tags [style]', 'https://huggingface.co/Suarify/kucing-tts-1m', 'Same 1M graph as Arif; expression comes from [style] tags and event clips in the text.', true),
  gita: voiceInfo('gita', 'Gita', 'female', 'soft female voice, gentle and clear', 'https://huggingface.co/Suarify/kucing-tts-1m', '1M voice (under 1 MB), derived from the 0.2 series.', false),
  gita_expression: voiceInfo('gita_expression', 'Gita Expression', 'expressive', 'same 1M graph; prosody tags [style]', 'https://huggingface.co/Suarify/kucing-tts-1m', 'Same 1M graph as Gita; expression comes from [style] tags and event clips in the text.', true),
  danial: voiceInfo('danial', 'Danial', 'male', 'male voice, natural male pitch', 'https://huggingface.co/Suarify/kucing-tts-1m', '1M voice (under 1 MB), derived from the 0.2 series.', false),
  danial_expression: voiceInfo('danial_expression', 'Danial Expression', 'expressive', 'same 1M graph; prosody tags [style]', 'https://huggingface.co/Suarify/kucing-tts-1m', 'Same 1M graph as Danial; expression comes from [style] tags and event clips in the text.', true),
  elena: voiceInfo('elena', 'Elena', 'female', 'female voice, calm and clear', 'https://huggingface.co/Suarify/kucing-tts-1m', '1M voice (under 1 MB), derived from the 0.2 series.', false),
  elena_expression: voiceInfo('elena_expression', 'Elena Expression', 'expressive', 'same 1M graph; prosody tags [style]', 'https://huggingface.co/Suarify/kucing-tts-1m', 'Same 1M graph as Elena; expression comes from [style] tags and event clips in the text.', true),
  omar: voiceInfo('omar', 'Omar', 'male', 'male voice, natural male pitch', 'https://huggingface.co/Suarify/kucing-tts-1m', '1M voice (under 1 MB), derived from the 0.2 series.', false),
  omar_expression: voiceInfo('omar_expression', 'Omar Expression', 'expressive', 'same 1M graph; prosody tags [style]', 'https://huggingface.co/Suarify/kucing-tts-1m', 'Same 1M graph as Omar; expression comes from [style] tags and event clips in the text.', true),
  eda: voiceInfo('eda', 'Eda', 'female', 'soft female voice, warm and calm', 'https://huggingface.co/Suarify/kucing-tts-1m', '1M voice (under 1 MB), derived from the 0.2 series.', false),
  eda_expression: voiceInfo('eda_expression', 'Eda Expression', 'expressive', 'same 1M graph; prosody tags [style]', 'https://huggingface.co/Suarify/kucing-tts-1m', 'Same 1M graph as Eda; expression comes from [style] tags and event clips in the text.', true),
  gary: voiceInfo('gary', 'Gary', 'androgynous', 'androgynous voice, light, text-side F0', 'https://huggingface.co/Suarify/kucing-tts-1m', '1M voice (under 1 MB), derived from the 0.2 series.', false),
  gary_expression: voiceInfo('gary_expression', 'Gary Expression', 'expressive', 'same 1M graph; prosody tags [style]', 'https://huggingface.co/Suarify/kucing-tts-1m', 'Same 1M graph as Gary; expression comes from [style] tags and event clips in the text.', true),
});
export const DEFAULT_VOICE = 'elena';

const instances = new Map();

// Resolve a model id from voice, version label/id or an explicit repo id.
export function resolveModel(voice, { version, model } = {}) {
  if (model) return model;
  if (!voice) return DEFAULT_MODEL;
  const info = VOICES[voice];
  if (!info) throw new Error(`Unknown voice "${voice}". Choose one of: ${Object.keys(VOICES).join(', ')}`);
  if (version) {
    const found = VOICE_VERSIONS[voice].find((v) => v.id === version || v.label === version);
    if (!found) throw new Error(`Unknown version "${version}" for ${voice}. Choose one of: ${VOICE_VERSIONS[voice].map((v) => v.label).join(', ')}`);
    return found.id;
  }
  return info.model;
}

let runtimeCheck;
async function assertRuntime() {
  if (typeof process === 'undefined' || !process.versions?.node) return;
  if (!runtimeCheck) runtimeCheck = checkOnnxRuntime();
  const result = await runtimeCheck;
  if (!result.ok) {
    throw new Error(`Kucing: native ONNX runtime unavailable (${result.error}). ${result.suggestion}`);
  }
}

// Load (and reuse) a synthesized model instance.
export async function loadTTS(options = {}) {
  await assertRuntime();
  const {
    voice = DEFAULT_VOICE,
    model,
    version,
    device = 'auto',
    dtype = 'q8',
    local = false,
    modelRoot,
    sessionOptions,
    progressCallback,
    g2p,
  } = options;

  const id = resolveModel(voice, { model, version });
  const key = JSON.stringify([id, voice, device, dtype, local, modelRoot ?? null]);
  let pending = instances.get(key);
  if (!pending) {
    pending = Kucing.load({ model: id, voice, device, dtype, local, modelRoot, sessionOptions, progressCallback, g2p });
    instances.set(key, pending);
    pending.catch(() => instances.delete(key));
  }
  return pending;
}

function splitOptions(options) {
  const {
    voice, model, version, device, dtype, local, modelRoot, sessionOptions, progressCallback, g2p,
    speed = 1.0, pause = 0.12, firstMax = FIRST_MAX, effects, style = null, amount = 1,
  } = options;
  return {
    load: { voice, model, version, device, dtype, local, modelRoot, sessionOptions, progressCallback, g2p },
    synth: { speed, pause, firstMax, style, amount },
    effects,
  };
}

// All speakers and every published version, ready for a dropdown or API response.
export function listVoices() {
  return Object.entries(VOICES).map(([key, info]) => ({
    key,
    name: info.name,
    gender: info.gender,
    sub: info.sub,
    note: info.note,
    card: info.card,
    defaultVersion: VOICE_VERSIONS[key][0].label,
    versions: VOICE_VERSIONS[key].map((v) => ({ ...v })),
  }));
}

// Versions for one speaker (or every speaker when no key is given).
export function listVersions(voice) {
  if (voice) {
    if (!VOICE_VERSIONS[voice]) throw new Error(`Unknown voice "${voice}". Choose one of: ${Object.keys(VOICES).join(', ')}`);
    return VOICE_VERSIONS[voice].map((v) => ({ ...v }));
  }
  return Object.fromEntries(Object.entries(VOICE_VERSIONS).map(([k, v]) => [k, v.map((x) => ({ ...x }))]));
}

// Browser helper: save PCM or a WAV ArrayBuffer as a downloaded .wav file.
export function downloadWav(wavOrAudio, options = {}) {
  if (typeof document === 'undefined') throw new Error('downloadWav() only works in a browser. In Node use writeFileSync(path, Buffer.from(wav)).');
  const { filename = 'kucing-tts-1m.wav', sampleRate = SAMPLE_RATE } = options;
  const buffer = wavOrAudio instanceof ArrayBuffer ? wavOrAudio : encodeWav(wavOrAudio, sampleRate);
  const url = URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}

// One-shot synthesis. Returns float32 PCM plus a ready-to-use WAV ArrayBuffer.
export async function speak(text, options = {}) {
  const { load, synth, effects } = splitOptions(options);
  const tts = await loadTTS(load);
  const result = await tts.speak(text, synth);
  const audio = effects ? applyEffects(result.audio, { sampleRate: result.sampleRate, effects }) : result.audio;
  return { audio, sampleRate: result.sampleRate, wav: encodeWav(audio, result.sampleRate) };
}

// Incremental synthesis: yields one Float32Array per piece as soon as it is ready.
// Effects are stateful, so use speak()/speakPCM() when applying them, or collect
// the chunks and call applyEffects() on the result yourself.
export async function* stream(text, options = {}) {
  const { load, synth } = splitOptions(options);
  const tts = await loadTTS(load);
  yield* tts.stream(text, synth);
}

// Collect a stream into a single Float32Array (useful when you want PCM without WAV).
export async function speakPCM(text, options = {}) {
  const chunks = [];
  for await (const chunk of stream(text, options)) chunks.push(chunk);
  const audio = concatFloat32(chunks);
  return {
    audio: options.effects ? applyEffects(audio, { sampleRate: SAMPLE_RATE, effects: options.effects }) : audio,
    sampleRate: SAMPLE_RATE,
  };
}
