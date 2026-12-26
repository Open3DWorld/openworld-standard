// Reads a .glb without dependency: triangles, bounding box, terrain vertices.
import fs from "node:fs";

const mul = (a, b) => a.map((_, i) => [0, 1, 2, 3].reduce((s, k) => s + a[k * 4 + (i % 4)] * b[((i / 4) | 0) * 4 + k], 0));
const local = (n) => {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [sx, sy, sz] = n.scale || [1, 1, 1], [tx, ty, tz] = n.translation || [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
};
const apply = (m, v) => [0, 1, 2].map((a) => m[a] * v[0] + m[4 + a] * v[1] + m[8 + a] * v[2] + m[12 + a]);
const TERRAIN = /^(terrain|ground)$/i;

export function readGlb(file) {
  const b = fs.readFileSync(file);
  if (b.length < 20 || b.readUInt32LE(0) !== 0x46546c67 || b.readUInt32LE(4) !== 2 || b.readUInt32LE(8) !== b.length || b.readUInt32LE(16) !== 0x4e4f534a)
    throw new Error("not a binary glTF 2.0 file (.glb)");
  const n0 = b.readUInt32LE(12), g = JSON.parse(b.subarray(20, 20 + n0).toString("utf8"));
  const bin = b.subarray(28 + n0);
  const external = [...(g.buffers || []), ...(g.images || [])].filter((x) => x.uri && !x.uri.startsWith("data:")).length;
  const refused = (g.extensionsUsed || []).filter((x) => /draco|meshopt|basisu|gpu_instancing/i.test(x));
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity], ground = [];
  let triangles = 0;
  const visit = (i, parent) => {
    const n = g.nodes[i], m = mul(parent, local(n));
    for (const p of n.mesh == null ? [] : g.meshes[n.mesh].primitives) {
      const pos = g.accessors[p.attributes.POSITION], count = p.indices == null ? pos.count : g.accessors[p.indices].count, mode = p.mode ?? 4;
      triangles += mode === 4 ? count / 3 : mode > 4 ? count - 2 : 0;
      const k = pos.normalized ? { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[pos.componentType] : 1;
      for (let c = 0; c < 8; c++) {
        const w = apply(m, [0, 1, 2].map((a) => ((c >> a) & 1 ? pos.max[a] : pos.min[a]) / k));
        for (let a = 0; a < 3; a++) { min[a] = Math.min(min[a], w[a]); max[a] = Math.max(max[a], w[a]); }
      }
      const isGround = TERRAIN.test(n.name || "") || TERRAIN.test(g.materials?.[p.material]?.name || "");
      if (isGround && pos.componentType === 5126 && !refused.length) {
        const view = g.bufferViews[pos.bufferView], stride = view.byteStride || 12, start = (view.byteOffset || 0) + (pos.byteOffset || 0);
        for (let s = 0; s < pos.count; s++) ground.push(apply(m, [0, 4, 8].map((d) => bin.readFloatLE(start + s * stride + d))));
      }
    }
    for (const c of n.children || []) visit(c, m);
  };
  for (const i of g.scenes[g.scene || 0].nodes) visit(i, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  return { bytes: b.length, triangles: Math.round(triangles), external, refused, min, max, ground };
}
