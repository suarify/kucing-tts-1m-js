// Lightweight checks that need neither a model download nor a GPU.
import assert from 'assert';
import { createG2P, normalize, G2P } from '../src/g2p/index.js';
import { encodeWav, concatFloat32 } from '../src/wav.js';
import { applyEffects, FX_PRESETS, listFxParameters, listFxPresets } from '../src/effects.js';
import { segments, contour, styles, events } from '../src/prosody.js';
import { listVoices, listVersions, resolveModel, EXP_STYLES, EXP_EVENTS } from '../src/index.js';

const g2p = createG2P();
assert.ok(g2p instanceof G2P);

assert.equal(normalize('RM12.50'), 'dua belas ringgit lima puluh sen');
const phonemes = g2p.phonemize('Selamat pagi');
assert.ok(phonemes.length > 0, 'phonemize should produce phonemes');
const ids = g2p.tokens(phonemes);
assert.equal(ids[0], 0);
assert.equal(ids[ids.length - 1], 0);
assert.ok(ids.every((x) => Number.isInteger(x) && x >= 0 && x < 179));

// Prosody: tags, events and per-token contours (the 1M graph interface).
const pieces = segments('[gembira] Selamat pagi. [ketawa] Terima kasih.', g2pFrontend(), 'neutral');
function g2pFrontend() { return { g: g2p, normalize, chunk: (ph, n) => [ph] }; }
assert.ok(pieces.some((p) => p.event === 'ketawa'), 'event piece parsed');
const speech = pieces.find((p) => !p.event);
assert.equal(speech.style, 'gembira');
assert.ok(speech.ids.length > 2 && speech.ids.length <= 402);
const c = contour(speech, { speed: 1, amount: 1 });
for (const arr of [c.tempo, c.pitch, c.energy]) {
  assert.equal(arr.length, speech.ids.length);
  assert.ok(arr.every((x) => Number.isFinite(x) && x > 0));
}
assert.ok(Object.keys(styles).includes('keliru') && events.includes('ketawa'));
assert.ok('sedih' in EXP_STYLES && EXP_EVENTS.includes('nangis'));

// Voice catalogue: 8 base voices + expression aliases, all on the single 1M repo.
const keys = listVoices().map((v) => v.key);
assert.equal(keys.filter((k) => !k.endsWith('_expression')).length, 8);
assert.ok(keys.includes('elena') && keys.includes('elena_expression'));
assert.equal(resolveModel('elena'), 'Suarify/kucing-tts-1m');
assert.equal(listVersions('omar')[0].id, 'Suarify/kucing-tts-1m');

const wav = encodeWav(new Float32Array(100), 24000);
const view = new DataView(wav);
const tag = (o) => String.fromCharCode(view.getUint8(o), view.getUint8(o + 1), view.getUint8(o + 2), view.getUint8(o + 3));
assert.equal(tag(0), 'RIFF');
assert.equal(tag(8), 'WAVE');
assert.equal(view.getUint32(24, true), 24000);
assert.equal(wav.byteLength, 44 + 100 * 2);

const joined = concatFloat32([new Float32Array([1, 2]), new Float32Array([3])]);
assert.deepEqual(Array.from(joined), [1, 2, 3]);

const src = new Float32Array(2400);
for (let i = 0; i < src.length; i++) src[i] = Math.sin(i / 8) * 0.5;
const processed = applyEffects(src, { effects: 'Warm + presence' });
assert.equal(processed.length, src.length);
assert.ok(processed.every((x) => Number.isFinite(x) && Math.abs(x) <= 1.001));
assert.ok(listFxParameters().length >= 5);
assert.ok(Object.keys(listFxPresets()).length === Object.keys(FX_PRESETS).length);

console.log('smoke tests passed');
