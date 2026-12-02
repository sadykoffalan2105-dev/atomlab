// TTF → WOFF2 для шрифта плеера (Onest): все таблицы без преобразований (glyf/loca — null transform), сжатие Brotli
// из node:zlib. Запуск: node scripts/formation-school/ttf2woff2.mjs <вход.ttf> <выход.woff2>
// Источник: docs/plans/formation-school/sketch/fonts/Onest.ttf (193 КБ) → src/lab/formationSchool/engine/fonts/Onest.woff2 (≈ 89 КБ).
import fs from 'node:fs'
import zlib from 'node:zlib'
const src = fs.readFileSync(process.argv[2])
const flavor = src.readUInt32BE(0), n = src.readUInt16BE(4)
const tables = []
for (let i = 0; i < n; i++) {
  const o = 12 + i * 16
  tables.push({ tag: src.toString('latin1', o, o + 4), off: src.readUInt32BE(o + 8), len: src.readUInt32BE(o + 12) })
}
const b128 = (v) => { const out = []; do { out.unshift(v & 0x7f); v >>>= 7 } while (v); return out.map((x, i) => (i < out.length - 1 ? x | 0x80 : x)) }
const dir = []
for (const t of tables) {
  const nullT = t.tag === 'glyf' || t.tag === 'loca'
  dir.push(63 | ((nullT ? 3 : 0) << 6))
  dir.push(...Buffer.from(t.tag, 'latin1'))
  dir.push(...b128(t.len))
}
const data = Buffer.concat(tables.map((t) => src.subarray(t.off, t.off + t.len)))
const comp = zlib.brotliCompressSync(data, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_MODE]: zlib.constants.BROTLI_MODE_FONT, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: data.length } })
const sfntSize = 12 + 16 * n + tables.reduce((s, t) => s + ((t.len + 3) & ~3), 0)
const head = Buffer.alloc(48)
const total = (48 + dir.length + comp.length + 3) & ~3
head.write('wOF2', 0, 'latin1'); head.writeUInt32BE(flavor, 4); head.writeUInt32BE(total, 8); head.writeUInt16BE(n, 12); head.writeUInt16BE(0, 14)
head.writeUInt32BE(sfntSize, 16); head.writeUInt32BE(comp.length, 20); head.writeUInt16BE(1, 24); head.writeUInt16BE(0, 26)
const body = Buffer.concat([head, Buffer.from(dir), comp])
const out = Buffer.concat([body, Buffer.alloc(total - body.length)])
fs.writeFileSync(process.argv[3], out)
console.log('tables', tables.map((t) => t.tag).join(' '), '| ttf', src.length, '→ woff2', out.length)
