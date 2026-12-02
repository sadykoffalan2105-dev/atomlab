// Раскладка плеера по размеру окна. Кадр всегда 16:9 (Stage считает px на единицу = ширина / 20).
//  wide   — кадр ≥ 760 px: подпись шага в кадре, панель управления под кадром;
//  side   — альбомный телефон / низкое окно: кадр слева, подпись шага справа (внешний слот), панель снизу;
//  column — портрет: кадр сверху во всю ширину, подпись шага под ним обычным текстом, крупная панель внизу.

export type PlayerLayoutMode = 'wide' | 'side' | 'column'
export type PlayerLayout = { mode: PlayerLayoutMode; w: number; h: number; slotW: number; pad: number }

/** ширина кадра, с которой подпись шага помещается в кадр (как compact: 'auto' в mount.ts) */
export const COMPACT_W = 760
const AR = 16 / 9
/** высота панели управления в одну строку, px (как .bar в стилях плеера) */
export const BAR_H = 60
/** панель в две строки (режим column), px */
const BAR2_H = 124

export function playerLayout(W: number, H: number, fullscreen: boolean): PlayerLayout {
  W = Math.max(240, Math.floor(W)); H = Math.max(240, Math.floor(H))
  const column: PlayerLayout = { mode: 'column', w: W, h: Math.floor(W / AR), slotW: W, pad: 0 }
  if (W / H < 1.2 || W < 520) return column
  const pad = fullscreen ? 0 : W >= 1000 && H >= 640 ? 24 : 10
  const availW = W - 2 * pad, availH = H - 2 * pad - BAR_H
  const wide = Math.floor(Math.min(availW, availH * AR))
  if (wide >= COMPACT_W) return { mode: 'wide', w: wide, h: Math.floor(wide / AR), slotW: 0, pad }
  // окно узковато, но высокое: кадр во всю ширину (подпись ещё помещается в кадр), панель под ним
  if (W >= COMPACT_W && column.h + BAR2_H <= H) return column
  const slotW = Math.round(Math.min(360, Math.max(200, W * 0.3)))
  const w = Math.floor(Math.min(availW - slotW - 12, availH * AR))
  return { mode: 'side', w, h: Math.floor(w / AR), slotW, pad }
}
