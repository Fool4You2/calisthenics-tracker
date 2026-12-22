// Reads the words in photos, on the person's own device: the photos are never sent anywhere or kept.
// The reader (Tesseract, about 7 MB) is only fetched when someone adds a photo.
import languageUrl from "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url";
import { createWorker, PSM, type Worker } from "tesseract.js";
import coreUrl from "tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url";
import plainCoreUrl from "tesseract.js-core/tesseract-core-lstm.wasm.js?url";
import workerUrl from "tesseract.js/dist/worker.min.js?url";
import { missedDays, type Word } from "../engine/readPlan";

const full = (url: string) => new URL(url, location.href).href;

/** Whether this browser has the faster kind of maths the main reader needs. */
const fast = () => WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));

let ready: Promise<Worker> | undefined;
let onProgress: ((done: number) => void) | undefined;

function reader(): Promise<Worker> {
  ready ??= (async () => {
    // Fetched here first: the reader never answers if one of its own downloads fails.
    const core = full(fast() ? coreUrl : plainCoreUrl), language = full(languageUrl);
    for (const url of [language, core]) {
      const res = await fetch(url);
      if (!res.ok) throw new Error("The photo reader could not be fetched.");
      await res.arrayBuffer();
    }
    const worker = await createWorker("eng", 1, {
      langPath: language.slice(0, language.lastIndexOf("/")),
      workerPath: full(workerUrl), corePath: core, cacheMethod: "none",
      logger: (m) => { if (m.status === "recognizing text") onProgress?.(m.progress); },
    });
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, user_defined_dpi: "300" });
    return worker;
  })();
  ready.catch(() => { ready = undefined; });
  return ready;
}

/** Free the reader's memory once the person has moved on. */
export async function closeReader() {
  const was = ready;
  ready = undefined;
  await was?.then((w) => w.terminate()).catch(() => undefined);
}

/** A clean black-on-white copy: big enough to read, the right way round, with shadows evened out. */
export async function prepare(file: Blob): Promise<HTMLCanvasElement> {
  const img = await createImageBitmap(file, { imageOrientation: "from-image" });
  const long = Math.max(img.width, img.height);
  const scale = Math.min(3, Math.max(1, 2400 / long)) * (long > 3200 ? 3200 / long : 1);
  const w = Math.round(img.width * scale), h = Math.round(img.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  g.imageSmoothingQuality = "high";
  g.fillStyle = "#fff";
  g.fillRect(0, 0, w, h);
  g.drawImage(img, 0, 0, w, h);
  img.close();
  const px = g.getImageData(0, 0, w, h);
  const grey = new Uint8ClampedArray(w * h);
  for (let i = 0; i < grey.length; i++) grey[i] = px.data[i * 4] * 0.3 + px.data[i * 4 + 1] * 0.59 + px.data[i * 4 + 2] * 0.11;

  // Compare each spot with the brightness around it, so shadows, dark screens and coloured headings all come out the same.
  const cell = Math.max(32, Math.round(Math.max(w, h) / 24));
  const cw = Math.ceil(w / cell), ch = Math.ceil(h / cell);
  const around = new Float32Array(cw * ch);
  for (let cy = 0; cy < ch; cy++) for (let cx = 0; cx < cw; cx++) {
    const seen: number[] = [];
    for (let y = cy * cell; y < Math.min(h, (cy + 1) * cell); y += 3) for (let x = cx * cell; x < Math.min(w, (cx + 1) * cell); x += 3) seen.push(grey[y * w + x]);
    seen.sort((a, b) => a - b);
    around[cy * cw + cx] = seen[seen.length >> 1] ?? 255; // the middle value is the background: ink covers less than half
  }
  const at = (cx: number, cy: number) => around[Math.min(ch - 1, Math.max(0, cy)) * cw + Math.min(cw - 1, Math.max(0, cx))];
  for (let y = 0; y < h; y++) {
    const fy = y / cell - 0.5, y0 = Math.floor(fy), ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = x / cell - 0.5, x0 = Math.floor(fx), tx = fx - x0;
      const back = (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty;
      const v = grey[y * w + x];
      // On a dark background the ink is the lighter part.
      const ink = back < 110 ? (v - back) / Math.max(60, 255 - back) : (back - v) / Math.max(60, back);
      const out = 255 - Math.max(0, Math.min(1, ink * 1.6 - 0.12)) * 255;
      const i = (y * w + x) * 4;
      px.data[i] = px.data[i + 1] = px.data[i + 2] = out;
    }
  }
  // Rub out the lines of a table: words boxed in by them are easily missed.
  const least = Math.round(Math.max(w, h) / 12);
  const lines: number[] = [];
  const run = (start: number, step: number, count: number) => {
    let from = -1;
    for (let k = 0; k <= count; k++) {
      const dark = k < count && px.data[(start + k * step) * 4] < 170;
      if (dark && from < 0) from = k;
      if (!dark && from >= 0) {
        if (k - from >= least) for (let q = from; q < k; q++) lines.push(start + q * step);
        from = -1;
      }
    }
  };
  for (let y = 0; y < h; y++) run(y * w, 1, w);
  for (let x = 0; x < w; x++) run(x, w, h);
  for (const i of lines) px.data[i * 4] = px.data[i * 4 + 1] = px.data[i * 4 + 2] = 255;
  g.putImageData(px, 0, 0);
  return canvas;
}

/** The words in one photo and where they are. */
export async function readPhoto(file: Blob, progress?: (done: number) => void): Promise<Word[]> {
  const canvas = await prepare(file);
  const worker = await reader();
  onProgress = progress;
  const words = await recognise(worker, canvas);
  onProgress = undefined;
  const strip = missedDays(words);
  if (!strip) return words;
  const top = Math.round(strip.y0), part = document.createElement("canvas");
  part.width = canvas.width;
  part.height = Math.min(canvas.height - top, Math.round(strip.y1 - strip.y0));
  part.getContext("2d")!.drawImage(canvas, 0, -top);
  await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
  const again = (await recognise(worker, part)).map((x) => ({ ...x, y0: x.y0 + top, y1: x.y1 + top }));
  await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
  const mid = (w: Word) => (w.y0 + w.y1) / 2;
  return [...words.filter((w) => mid(w) < strip.y0 || mid(w) > strip.y1), ...again];
}

async function recognise(worker: Worker, canvas: HTMLCanvasElement): Promise<Word[]> {
  const { data } = await worker.recognize(canvas, {}, { blocks: true, text: false });
  return (data.blocks ?? []).flatMap((b) => b.paragraphs).flatMap((p) => p.lines).flatMap((l) => l.words)
    .filter((w) => w.confidence > 25 && w.text.trim())
    .map((w) => ({ text: w.text.trim(), ...w.bbox }));
}
