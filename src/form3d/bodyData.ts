// The anatomy model's geometry, from the compact file made by scripts/build-body.mjs.
// Positions are in metres, y up, the model facing +z, standing with arms out in an A.
import { unpack } from "./pack";

export interface BodyData {
  positions: Float32Array;
  index: Uint16Array | Uint32Array;
  min: [number, number, number];
  max: [number, number, number];
}

export function parseBody(buf: ArrayBuffer): BodyData {
  const dv = new DataView(buf);
  const tag = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (tag !== "BODY") throw new Error("Not a body file");
  const n = dv.getUint32(4, true);
  const ni = dv.getUint32(8, true);
  const min = [0, 1, 2].map((k) => dv.getFloat32(12 + k * 4, true)) as [number, number, number];
  const max = [0, 1, 2].map((k) => dv.getFloat32(24 + k * 4, true)) as [number, number, number];
  const q = new Uint16Array(buf, 36, n * 3);
  const positions = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) {
    const k = i % 3;
    positions[i] = min[k] + (q[i] / 65535) * (max[k] - min[k]);
  }
  const at = 36 + n * 6;
  const index = n < 65536 ? new Uint16Array(buf.slice(at, at + ni * 2)) : new Uint32Array(buf.slice(at, at + ni * 4));
  return { positions, index, min, max };
}

let cached: Promise<BodyData> | undefined;
/** The model, unpacked from the app's own code (see pack.ts). */
export function loadBody(): Promise<BodyData> {
  cached ??= import("virtual:body-model").then(async ({ default: packed }) => {
    if (!packed) throw new Error("This copy of the app has no 3D body");
    return parseBody(await unpack(packed));
  });
  return cached;
}
