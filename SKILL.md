# SKILL.md — @suarify/kucing-tts-1m

Agent guide for Malay text-to-speech with the sub-1 MB Kucing TTS 1M voices in browsers and Node.js. No API key; synthesis runs locally.

## Install

```bash
npm i @suarify/kucing-tts-1m
```

Node 20+ for server-side inference (bundled `onnxruntime-node` dependency). Browsers use `onnxruntime-web` (WASM; 1M Conv graphs are currently WASM-only in practice).

## One-shot speech

```js
import { speak } from '@suarify/kucing-tts-1m';

const { wav, audio, sampleRate } = await speak(
  'Selamat pagi, boleh saya bantu encik hari ini?',
  { voice: 'elena', speed: 1 }
);

new Audio(URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }))).play(); // browser

// Node: writeFileSync('out.wav', Buffer.from(wav));
```

## Voices

`elena` (default, female), `omar`, `arif`, `danial` (male), `seri`, `eda`, `gita` (female), `gary` (androgynous). All live in the single repo `Suarify/kucing-tts-1m` at `voices/<voice>/onnx/model_quantized.onnx` (~0.999 MB each). `<voice>_expression` keys exist for picker compatibility and resolve to the same graph.

```js
import { listVoices, resolveModel } from '@suarify/kucing-tts-1m';
listVoices().map((v) => v.key);
resolveModel('omar'); // 'Suarify/kucing-tts-1m'
```

## Expression (prosody tags in text)

Styles adjust pitch/energy/timing per token: `[gembira]`, `[sedih]`, `[tenang]`, `[keliru]`/`[bingung]`, `[terkejut]`, `[kecewa]`, `[marah]`, `[takut]`, `[penat]`; end with `[neutral]`/`[reset]`. Events insert recordings: `[ketawa]`, `[hela]`, `[nangis]`, `[tercungap]`.

```js
await speak('[gembira] Wah, seronoknya! [ketawa] [tenang] Tak apa, kita cuba sekali lagi.', { voice: 'seri' });
await speak('Betul ke kita jumpa esok pagi?', { voice: 'omar', style: 'keliru' }); // initial style option
```

Options: `speed` (clamped to the prosody range 0.7–1.25), `amount` (prosody strength 0–1.4, default 1), `style` (initial style name).

## Streaming

```js
import { stream, concatFloat32, encodeWav, SAMPLE_RATE } from '@suarify/kucing-tts-1m';
const chunks = [];
for await (const pcm of stream('[gembira] Selamat pagi!', { voice: 'eda' })) chunks.push(pcm);
const wav = encodeWav(concatFloat32(chunks), SAMPLE_RATE);
```

## Repeated calls / lower level

```js
import { loadTTS } from '@suarify/kucing-tts-1m';
const tts = await loadTTS({ voice: 'elena', progressCallback: (p) => console.log(p) });
const { audio, sampleRate } = await tts.speak('Selamat malam.', { speed: 0.95 });
```

`Kucing.load({ voice, model, device, local, modelRoot, progressCallback })` also works directly. `model` may be an HF repo id with the `voices/<voice>/…` layout or a direct `.onnx` URL/path.

## Effects

```js
const { wav } = await speak('Selamat malam.', { voice: 'elena', effects: { preset: 'Warm + presence' } });
```

Presets mirror the demo: `No effects`, `Warm + presence`, `Brighter`, `Haas double`, `Chorus thick`, `Drag tail`, `Small room`, `Smooth the robot`. Use `speak`/`speakPCM` with effects (stateful chain), or collect stream chunks and `applyEffects`.

## Front end / prosody internals

```js
import { normalize, createG2P } from '@suarify/kucing-tts-1m';
import { segments, contour, styles, events } from '@suarify/kucing-tts-1m/prosody';
```

Graph inputs per chunk: `input_ids` int64 [1,T] (zero boundary tokens, T ≤ 402), `speed`/`f0_scale`/`energy` float32 [T] from `contour()`.

## Runtime check (Node)

```js
import { checkOnnxRuntime } from '@suarify/kucing-tts-1m';
const r = await checkOnnxRuntime(); // { ok, info, error?, suggestion? }
```

## Limits and 1M vs 8M stats

- Synthetic speech: disclose to listeners.
- Occasional missing/changed words, especially short questions; expression can sound exaggerated. Verify names/numbers by ear.
- Quality is below the 8 MB `@suarify/kucing-tts`; use that when size is secondary.
- Local check (11 sentences, Elena+Omar, faster-whisper large-v3 int8; currency sentence excluded): 1M CER 12.6% mean / 10.8% median, WER 26.7% / 25.0%; 8M CER 7.8% / 7.2%, WER 17.8% / 14.3%. Published 8M Elena CER (40 held-out, Whisper large-v3): 8.43% mean / 4.0% median; 1M CER/WER are not published on that set.
- Scicom Tiny Malaysian STT (additional): Elena validation CER 8M 5.69% / 1M pilot 7.95% / 1M v2 7.67%; Elena development CER 11.55% / 21.07% / 19.33%; Seri validation 3.35% / 5.58% / 6.27%, development 10.13% / 17.82% / 13.18%; six-voice mean CER 4.23% (source) / 7.34% (1M neutral) / 7.01% (1M expression). Pitch spread (F0 std Hz): Seri 38.1 / 16.7 / 31.6, Elena 30.2 / 13.6 / 25.9.
- Speed (local, 1 thread median Elena/Omar/Seri): 1M ~27× realtime, 8M ~24× realtime. Model size ~0.999 MB vs ~8.46 MB per voice; published 8M inference params 3.65M, 1M stored elements ~0.93M (local graph count).
- Browsers run 1M graphs on WASM today (compact Conv layers are rejected by current WebGPU kernels).
- Model size excludes ONNX Runtime, G2P frontend and event clips; inference memory is higher than file size.
