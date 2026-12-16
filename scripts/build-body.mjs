// Turns the anatomy model (.glb) into the app's compact body file: world-space positions,
// welded into shared vertices, quantised to 16 bits, plus triangle indices.
// Usage: node scripts/build-body.mjs <model.glb> [out=local-models/sketchfab-muscular/body.bin]
// The model may not be published, so its file stays in local-models/, which git ignores.
import { readFileSync, writeFileSync } from "node:fs";

const [src, out = "local-models/sketchfab-muscular/body.bin"] = process.argv.slice(2);
const buf = readFileSync(src);
if (buf.toString("latin1", 0, 4) !== "glTF") throw new Error("not a .glb file");
const jsonLen = buf.readUInt32LE(12);
const gltf = JSON.parse(buf.toString("utf8", 20, 20 + jsonLen));
const binStart = 20 + jsonLen + 8;

const mul = (a, b) => {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
};
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const read = (acc) => {
  const a = gltf.accessors[acc];
  const v = gltf.bufferViews[a.bufferView];
  const n = { VEC3: 3, SCALAR: 1 }[a.type];
  const at = binStart + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const stride = v.byteStride ?? n * (a.componentType === 5126 ? 4 : a.componentType === 5125 ? 4 : 2);
  const outArr = new Float64Array(a.count * n);
  for (let i = 0; i < a.count; i++)
    for (let k = 0; k < n; k++) {
      const p = at + i * stride + k * (a.componentType === 5123 ? 2 : 4);
      outArr[i * n + k] = a.componentType === 5126 ? buf.readFloatLE(p) : a.componentType === 5125 ? buf.readUInt32LE(p) : buf.readUInt16LE(p);
    }
  return outArr;
};

// Walk the scene, collecting every triangle in world space.
const tris = [];
const walk = (ni, parent) => {
  const node = gltf.nodes[ni];
  const m = mul(parent, node.matrix ?? I);
  if (node.mesh !== undefined)
    for (const prim of gltf.meshes[node.mesh].primitives) {
      const pos = read(prim.attributes.POSITION);
      const idx = prim.indices !== undefined ? read(prim.indices) : Float64Array.from({ length: pos.length / 3 }, (_, i) => i);
      for (const i of idx) {
        const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
        tris.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
      }
    }
  for (const c of node.children ?? []) walk(c, m);
};
for (const r of gltf.scenes[gltf.scene ?? 0].nodes) walk(r, I);

// Weld: points closer than a fraction of a millimetre become one vertex.
const key = (x, y, z) => `${Math.round(x * 2e4)},${Math.round(y * 2e4)},${Math.round(z * 2e4)}`;
const map = new Map();
const verts = [];
const index = new Uint32Array(tris.length / 3);
for (let i = 0; i < tris.length / 3; i++) {
  const k = key(tris[i * 3], tris[i * 3 + 1], tris[i * 3 + 2]);
  let v = map.get(k);
  if (v === undefined) {
    v = verts.length / 3;
    map.set(k, v);
    verts.push(tris[i * 3], tris[i * 3 + 1], tris[i * 3 + 2]);
  }
  index[i] = v;
}
const n = verts.length / 3;
const min = [Infinity, Infinity, Infinity];
const max = [-Infinity, -Infinity, -Infinity];
for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
  min[k] = Math.min(min[k], verts[i * 3 + k]);
  max[k] = Math.max(max[k], verts[i * 3 + k]);
}

// File: "BODY" | vertex count | index count | min xyz | max xyz | Uint16 positions | indices
// (Uint16 when there are fewer than 65536 vertices, else Uint32).
const head = Buffer.alloc(4 + 4 + 4 + 24);
head.write("BODY", 0, "latin1");
head.writeUInt32LE(n, 4);
head.writeUInt32LE(index.length, 8);
for (let k = 0; k < 3; k++) {
  head.writeFloatLE(min[k], 12 + k * 4);
  head.writeFloatLE(max[k], 24 + k * 4);
}
const q = new Uint16Array(n * 3);
for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) q[i * 3 + k] = Math.round(((verts[i * 3 + k] - min[k]) / (max[k] - min[k])) * 65535);
const idx = n < 65536 ? Uint16Array.from(index) : index;
writeFileSync(out, Buffer.concat([head, Buffer.from(q.buffer), Buffer.from(idx.buffer)]));
console.log(`vertices ${n}, triangles ${index.length / 3}, bounds`, min.map((v) => v.toFixed(3)), max.map((v) => v.toFixed(3)), `-> ${out}`);

// Analysis: slices up the body, with the left-right clusters in each.
if (process.env.SLICES) {
  const H = max[1] - min[1];
  for (let s = 0; s <= 50; s++) {
    const y0 = min[1] + (H * s) / 50;
    const xs = [];
    for (let i = 0; i < n; i++) if (Math.abs(verts[i * 3 + 1] - y0) < H * 0.004) xs.push([verts[i * 3], verts[i * 3 + 2]]);
    xs.sort((a, b) => a[0] - b[0]);
    const groups = [];
    for (const p of xs) {
      const g = groups[groups.length - 1];
      if (g && p[0] - g.x1 < 0.02) { g.x1 = p[0]; g.z0 = Math.min(g.z0, p[1]); g.z1 = Math.max(g.z1, p[1]); }
      else groups.push({ x0: p[0], x1: p[0], z0: p[1], z1: p[1] });
    }
    console.log(`y ${y0.toFixed(3)} (${(s * 2)}%)`, groups.map((g) => `[x ${g.x0.toFixed(3)}..${g.x1.toFixed(3)} z ${g.z0.toFixed(3)}..${g.z1.toFixed(3)}]`).join(" "));
  }
}
