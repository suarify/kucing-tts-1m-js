# @suarify/kucing-tts-1m

<img src="sample/client-side-testing/kucing-logo.png" alt="Kucing TTS cat mascot" width="160" />

[![npm version](https://img.shields.io/npm/v/@suarify/kucing-tts-1m)](https://www.npmjs.com/package/@suarify/kucing-tts-1m)
[![license](https://img.shields.io/npm/l/@suarify/kucing-tts-1m)](LICENSE)

**Links:** [npm](https://www.npmjs.com/package/@suarify/kucing-tts-1m) · [HF 1M demo](https://huggingface.co/spaces/Suarify/kucing-tts-1m) · [HF model repo](https://huggingface.co/Suarify/kucing-tts-1m) · [8 MB original](https://github.com/suarify/kucing-tts-js)

Malay (Bahasa Melayu) text-to-speech for browsers and Node.js with sub-1 MB voices. Eight voices live in one Hugging Face repo (`Suarify/kucing-tts-1m`), each graph under 1,000,000 bytes, with expression prosody tags and recorded event clips. Synthesis runs on the device — no API key, no server.

This package is maintained separately from [`@suarify/kucing-tts`](https://www.npmjs.com/package/@suarify/kucing-tts) (the 8 MB voices). The API is familiar; the models and prosody interface differ.

## Why Kucing TTS 1M

- Tiny download: under 1 MB per voice, about 88% smaller than the 8 MB originals.
- Expression built in: `[gembira]`, `[sedih]`, `[keliru]`… style tags shape pitch, energy and timing per token; `[ketawa]`, `[hela]`, `[nangis]`, `[tercungap]` insert recorded event audio.
- Private by design: WebGPU/WASM in the browser or ONNX Runtime in Node; text never leaves the device.
- Malay front end bundled: normalization + G2P with Malaysian English words handled.

## Try it

[![Kucing TTS 1M demo](https://raw.githubusercontent.com/suarify/kucing-tts-1m-js/main/docs/screenshot-gh-1m.jpg)](https://suarify.github.io/kucing-tts-1m-js/)

Open the [GitHub Pages demo](https://suarify.github.io/kucing-tts-1m-js/) or the [HF 1M demo](https://huggingface.co/spaces/Suarify/kucing-tts-1m) to type Malay text and listen in the browser.

### Sample audio

All eight voices saying **"Assalamualaikum, selamat pagi."** Raw 1M output, 24 kHz mono, no effects.

| Voice | Sample |
| --- | --- |
| **Elena** (female, default) | [▶ Listen](https://raw.githubusercontent.com/suarify/kucing-tts-1m-js/main/docs/audio/assalamualaikum-selamat-pagi-elena.wav) |
| **Omar** (male) | [▶ Listen](https://raw.githubusercontent.com/suarify/kucing-tts-1m-js/main/docs/audio/assalamualaikum-selamat-pagi-omar.wav) |
| **Seri** (female) | [▶ Listen](https://raw.githubusercontent.com/suarify/kucing-tts-1m-js/main/docs/audio/assalamualaikum-selamat-pagi-seri.wav) |
| **Eda** (female) | [▶ Listen](https://raw.githubusercontent.com/suarify/kucing-tts-1m-js/main/docs/audio/assalamualaikum-selamat-pagi-eda.wav) |
| **Arif** (male) | [▶ Listen](https://raw.githubusercontent.com/suarify/kucing-tts-1m-js/main/docs/audio/assalamualaikum-selamat-pagi-arif.wav) |
| **Danial** (male) | [▶ Listen](https://raw.githubusercontent.com/suarify/kucing-tts-1m-js/main/docs/audio/assalamualaikum-selamat-pagi-danial.wav) |
| **Gary** (androgynous) | [▶ Listen](https://raw.githubusercontent.com/suarify/kucing-tts-1m-js/main/docs/audio/assalamualaikum-selamat-pagi-gary.wav) |
| **Gita** (female) | [▶ Listen](https://raw.githubusercontent.com/suarify/kucing-tts-1m-js/main/docs/audio/assalamualaikum-selamat-pagi-gita.wav) |

## Get started

```bash
npm i @suarify/kucing-tts-1m
```

```js
import { speak } from '@suarify/kucing-tts-1m';

const { wav, sampleRate } = await speak(
  'Selamat pagi, boleh saya bantu encik hari ini?',
  { voice: 'elena', speed: 1 }
);

// Browser
new Audio(URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }))).play();
// Node.js (20+)
// import { writeFileSync } from 'node:fs';
// writeFileSync('out.wav', Buffer.from(wav));
```

### Expression tags and events

```js
await speak('[gembira] Wah, seronoknya! [ketawa] [tenang] Tak apa, kita cuba sekali lagi.', { voice: 'seri' });
await speak('Betul ke kita jumpa esok pagi?', { voice: 'omar', style: 'keliru' });
```

Styles: `neutral`/`reset`, `gembira`, `sedih`, `tenang`, `keliru` (alias `bingung`), `terkejut`, `kecewa`, `marah`, `takut`, `penat`. Events (inserted recordings): `ketawa`, `hela`, `nangis`, `tercungap`. A style stays active until the next style/reset tag.

### Streaming

```js
import { stream, concatFloat32, encodeWav, SAMPLE_RATE } from '@suarify/kucing-tts-1m';

const chunks = [];
for await (const pcm of stream('[gembira] Selamat pagi!', { voice: 'eda' })) chunks.push(pcm);
const wav = encodeWav(concatFloat32(chunks), SAMPLE_RATE);
```

## Voices

| Voice key | Gender | Model file |
| --- | --- | --- |
| `elena` (default) | female | `voices/elena/onnx/model_quantized.onnx` |
| `omar` | male | `voices/omar/onnx/model_quantized.onnx` |
| `seri` | female | `voices/seri/onnx/model_quantized.onnx` |
| `eda` | female | `voices/eda/onnx/model_quantized.onnx` |
| `arif` | male | `voices/arif/onnx/model_quantized.onnx` |
| `danial` | male | `voices/danial/onnx/model_quantized.onnx` |
| `gary` | androgynous | `voices/gary/onnx/model_quantized.onnx` |
| `gita` | female | `voices/gita/onnx/model_quantized.onnx` |

`<voice>_expression` keys also exist for compatibility with pickers built for the 8 MB package; they resolve to the same 1M graph (expression is via prosody tags).

```js
import { listVoices, listVersions, resolveModel } from '@suarify/kucing-tts-1m';
console.log(listVoices().map((v) => v.key));
console.log(resolveModel('elena')); // 'Suarify/kucing-tts-1m' (voice selects the subpath)
```

## Effects

```js
const { wav } = await speak('Selamat malam.', {
  voice: 'elena', speed: 0.95,
  effects: { preset: 'Warm + presence' },
});
```

Presets: `No effects`, `Warm + presence`, `Brighter`, `Haas double`, `Chorus thick`, `Drag tail`, `Small room`, `Smooth the robot`.

## API

- `speak`, `stream`, `speakPCM`, `loadTTS`, `Kucing`/`KucingTTS`/`KecilTTS`, `from_pretrained`
- `EXP_STYLES`, `EXP_EVENTS`, `EXP_REPO`, `REPO_ID`
- `encodeWav`, `concatFloat32`, `downloadWav`
- `applyEffects`, `listFxParameters`, `listFxPresets`, `FX_DEFAULTS`
- `normalize`, `createG2P`, `G2P`, `chunk`; prosody in `./prosody` (`segments`, `contour`, `styles`, `events`)
- `listVoices`, `listVersions`, `resolveModel`, `VOICES`, `VOICE_VERSIONS`
- `runtimeInfo`, `checkOnnxRuntime`

Common options: `voice`, `version`, `model` (repo id or direct `.onnx` URL/path), `speed` (0.7–1.25 for prosody contours; clamped downstream), `amount` (prosody strength, default 1), `style` (initial style), `pause`, `firstMax`, `effects`, `device`, `progressCallback`, `local`/`modelRoot`.

## Server-side ONNX

Node 20+ with the bundled `onnxruntime-node` dependency. Browsers use `onnxruntime-web`; 1M graphs currently run on WASM in browsers (compact Conv layers are rejected by current WebGPU kernels), with explicit `device: 'webgpu'` available to try.

## Technical specifications

| Spec | Value |
| --- | --- |
| Model file | ~0.999 MB int8 ONNX per voice (single HF repo) |
| Output | 24 kHz mono float32 waveform |
| Inputs | `input_ids` int64 [1,T]; `speed`, `f0_scale`, `energy` float32 [T] |
| Frontend limit | 402 tokens incl. boundary zeros per chunk |
| Runtime | onnxruntime-web (browser), onnxruntime-node (Node) |
| Voices | 8 speakers + prosody styles + 4 event clips per voice |

Derived from the Kucing 0.2 series: mixed-precision packing, shared timing/pitch predictor, voice-specific compact decoder. The model repo card lists per-voice checksums (`voices.json`) and sources (`SOURCES.txt`).

## Known limitations

- Occasional missing/changed words, especially short questions; expression can sound exaggerated. Check names, numbers and customer-facing prompts by ear.
- Shorter/earlier releases measure worse than the 8 MB models in the model-card listening checks — use `@suarify/kucing-tts` when quality matters more than size.
- Other languages and cross-language speech are not validated.
- Synthetic speech should be disclosed to listeners.

Built by [Suarify](https://suarify.my). See [NOTICE](NOTICE) for credits and terms.
