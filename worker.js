// Transcripción con Whisper (base, int8) en el navegador. Todos los archivos vienen de la propia página.
import { pipeline, env, Tensor } from './transformers.min.js';

const BASE = new URL('./', self.location.href).href;
const MODEL = 'whisper-base';
const SIZES = {
  'ort-wasm-simd-threaded.jsep.wasm': 21596019,
  'models/whisper-base/onnx/encoder_model_quantized.onnx': 23201314,
  'models/whisper-base/onnx/decoder_model_merged_quantized.onnx': 53693315,
  'models/whisper-base/tokenizer.json': 2480466,
};
const B64 = {};
function unb64(chunks) {
  let s = ''; const td = new TextDecoder();
  for (const c of chunks) s += td.decode(c, { stream: true });
  s += td.decode(); s = s.replace(/\s+/g, '');
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s);
  const bin = atob(s), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const TOTAL = Object.values(SIZES).reduce((a, b) => a + b, 0);
const post = (m, t) => self.postMessage(m, t || []);

// ---- almacenamiento local (IndexedDB) para no descargar el modelo cada vez ----
let dbp = null;
function db() {
  if (!dbp) dbp = new Promise((res) => {
    try {
      const r = indexedDB.open('trocea-modelo', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('f');
      r.onsuccess = () => res(r.result); r.onerror = () => res(null);
    } catch (e) { res(null); }
  });
  return dbp;
}
async function idb(key, val) {
  const d = await db(); if (!d) return null;
  return new Promise((res) => {
    try {
      const tx = d.transaction('f', val ? 'readwrite' : 'readonly'), st = tx.objectStore('f');
      const r = val ? st.put(val, key) : st.get(key);
      r.onsuccess = () => res(val ? true : r.result || null); r.onerror = () => res(null);
    } catch (e) { res(null); }
  });
}

let loaded = 0;
async function download(rel) {
  const parts = B64[rel], urls = (parts || ['']).map(s => BASE + rel + s);
  const out = [];
  for (const u of urls) {
    const r = await fetch(u);
    if (!r.ok) return null;
    const rd = r.body.getReader(), chunks = [];
    for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      chunks.push(value); loaded += value.length;
      post({ type: 'dl', loaded, total: TOTAL });
    }
    out.push(parts ? unb64(chunks) : new Blob(chunks));
  }
  return new Blob(out);
}
async function getFile(rel) {
  let blob = await idb(rel);
  if (blob) { loaded += SIZES[rel] || 0; post({ type: 'dl', loaded, total: TOTAL }); return blob; }
  blob = await download(rel);
  if (blob) await idb(rel, blob);
  return blob;
}

env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = BASE + 'models/';
env.useBrowserCache = false;
env.useFSCache = false;
env.useCustomCache = true;
env.customCache = {
  async match(key) {
    const k = String((key && key.url) || key);
    if (!k.startsWith(BASE)) return undefined;
    const rel = k.slice(BASE.length);
    const b = await getFile(rel);
    return b ? new Response(b, { headers: { 'content-length': String(b.size) } }) : undefined;
  },
  async put() {},
};

let asr = null;
async function load() {
  if (asr) return asr;
  const wasm = await getFile('ort-wasm-simd-threaded.jsep.wasm');
  const onnx = env.backends.onnx;
  onnx.wasm.wasmPaths = BASE;
  onnx.wasm.numThreads = 1;
  onnx.wasm.proxy = false;
  if (wasm) onnx.wasm.wasmBinary = new Uint8Array(await wasm.arrayBuffer());
  asr = await pipeline('automatic-speech-recognition', MODEL, {
    device: 'wasm',
    dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' },
  });
  return asr;
}

// Corta la señal en ventanas de hasta 30 s, buscando un silencio entre los 20 y 29,5 s.
function windows(a, sr) {
  const out = [], hop = Math.round(sr * 0.1);
  let s = 0;
  while (s < a.length) {
    let e = Math.min(a.length, s + 30 * sr);
    if (e < a.length) {
      let best = e - hop, bestE = Infinity;
      for (let p = s + 20 * sr; p + hop <= s + 29.5 * sr; p += hop) {
        let en = 0; for (let i = p; i < p + hop; i++) en += a[i] * a[i];
        if (en < bestE) { bestE = en; best = p + (hop >> 1); }
      }
      e = best;
    }
    out.push([s, e]); s = e;
  }
  return out;
}
const rms = (a) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += a[i] * a[i]; return Math.sqrt(s / Math.ceil(a.length / 4)); };
const JUNK = /amara\.org|subt[ií]tulos (realizados|por)|suscr[ií]bete|gracias por ver|thanks for watching/i;

// Detección de idioma: un paso del decodificador tras <|startoftranscript|>, y el token de idioma más probable.
async function detect(model, piece) {
  const m = model.model, gc = m.generation_config, l2i = gc.lang_to_id;
  const { input_features } = await model.processor(piece);
  const ids = new Tensor('int64', BigInt64Array.from([BigInt(gc.decoder_start_token_id)]), [1, 1]);
  const out = await m({ input_features, decoder_input_ids: ids });
  const lg = out.logits.data, V = out.logits.dims.at(-1), base = lg.length - V;
  let best = 'es', bv = -Infinity;
  for (const [tok, id] of Object.entries(l2i)) if (lg[base + id] > bv) { bv = lg[base + id]; best = tok.slice(2, -2); }
  return best;
}

self.onmessage = async (ev) => {
  const { id, audio, lang } = ev.data;
  const say = (m) => post({ id, ...m });
  try {
    say({ type: 'status', text: 'Preparando el modelo…' });
    const model = await load();
    say({ type: 'ready' });
    const sr = 16000, ws = windows(audio, sr);
    const speech = ws.filter(([s, e]) => e - s > sr * 0.5 && rms(audio.subarray(s, e)) > 0.004);
    if (!speech.length) { say({ type: 'done', lang: null }); return; }
    let code = lang && lang !== 'auto' ? lang : null;
    if (!code) { code = await detect(model, audio.subarray(...speech[0])); say({ type: 'lang', code }); }
    for (let w = 0; w < ws.length; w++) {
      const [s, e] = ws[w], piece = audio.subarray(s, e), off = s / sr;
      if (speech.includes(ws[w])) {
        const r = await model(piece, { task: 'transcribe', return_timestamps: true, language: code });
        const segs = (r.chunks || [{ timestamp: [0, (e - s) / sr], text: r.text }])
          .map(c => ({ t0: off + (c.timestamp[0] ?? 0), t1: off + (c.timestamp[1] ?? (e - s) / sr), text: (c.text || '').trim() }))
          .filter(c => c.text && !JUNK.test(c.text));
        if (segs.length) say({ type: 'segs', segs });
      }
      say({ type: 'progress', done: e / sr, total: audio.length / sr });
    }
    say({ type: 'done', lang: code });
  } catch (e) {
    say({ type: 'error', text: String((e && e.message) || e) });
  }
};
