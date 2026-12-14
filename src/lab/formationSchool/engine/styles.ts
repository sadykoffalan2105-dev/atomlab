// Стили кадра «Как образуется» (как sketch/stage.html), масштаб от ширины кадра: --s = ширина / 1280.
// Все правила внутри .fs-root, чтобы не задевать стили приложения. Шрифт Onest — только для плеера.
import onestUrl from './fonts/Onest.woff2'
import { CSS_VARS } from './palette'
import type { Theme } from './types'

/** px эскиза × масштаб, не меньше min px */
const px = (n: number): string => `calc(${n}px * var(--s))`
const fpx = (n: number, min: number): string => `max(${min}px, calc(${n}px * var(--s)))`

const vars = (th: Theme): string => Object.entries(CSS_VARS[th]).map(([k, v]) => `${k}:${v};`).join('')

export const FONT_FAMILY = "'FS Onest', 'Segoe UI', system-ui, sans-serif"

const CSS = `
@font-face { font-family: 'FS Onest'; src: url('${onestUrl}') format('woff2'); font-weight: 100 900; font-display: swap; }
.fs-root { position: relative; width: 100%; height: 100%; overflow: hidden; --s: 1; box-sizing: border-box;
  font-family: ${FONT_FAMILY}; -webkit-font-smoothing: antialiased; color: var(--ink); user-select: none; -webkit-user-select: none;
  background: radial-gradient(${px(1100)} ${px(620)} at 50% 44%, var(--bg1) 0%, var(--bg1) 38%, var(--bg2) 100%); }
.fs-root, .fs-capslot { line-height: normal; letter-spacing: normal; }
.fs-root *, .fs-capslot * { box-sizing: border-box; }
.fs-root[data-theme="light"], .fs-capslot[data-theme="light"] { ${vars('light')} }
.fs-root[data-theme="dark"], .fs-capslot[data-theme="dark"] { ${vars('dark')} }
.fs-gl { position: absolute; left: 0; top: 0; width: 100%; height: 100%; display: block; }
.fs-tint { position: absolute; inset: 0; pointer-events: none; display: none; }
.fs-labels, .fs-hud { position: absolute; inset: 0; pointer-events: none; }
.fs-root .lab { position: absolute; left: 0; top: 0; white-space: nowrap; line-height: 1.15; will-change: transform, opacity; }
.fs-root .lab.sym { font-weight: 800; text-align: center; letter-spacing: -0.01em; }
.fs-root .lab.sym small { display: block; font-size: 0.52em; font-weight: 700; opacity: 0.92; margin-top: -0.05em; letter-spacing: 0; }
.fs-root .lab.q { font-weight: 800; font-size: ${fpx(21, 10)}; }
.fs-root .lab.q.pos { color: var(--pos); } .fs-root .lab.q.neg { color: var(--neg); }
.fs-root .lab.sub { font-weight: 600; font-size: ${fpx(19, 10)}; color: var(--ink2); text-align: center; }
.fs-root .lab.sub b { color: var(--accent); font-weight: 800; }
.fs-root .lab.sub .s { display: block; font-size: ${fpx(15, 8.5)}; font-weight: 500; color: var(--muted); margin-top: ${px(3)}; }
.fs-root .lab.core { font-weight: 700; color: var(--muted); text-align: center; letter-spacing: -0.01em; }
.fs-root .lab.ox { font-weight: 800; font-size: ${fpx(15, 9)}; background: var(--chip); color: var(--chipink);
  border-radius: 0.7em; padding: 0.06em 0.5em; }
.fs-root .lab.ox.hot { background: var(--hot); color: #fff; }
.fs-root .lab.free { font-weight: 600; color: var(--ink2); text-align: center; }
.fs-root .lab.free.muted { color: var(--muted); font-weight: 500; }
.fs-root .lab.free.big { font-weight: 300; color: var(--dim); }
.fs-root .lab.free.tag { font-weight: 700; color: var(--accent); }
.fs-root .lab.free.box { background: var(--chip); color: var(--chipink); padding: ${px(7)} ${px(14)}; border-radius: ${px(10)}; font-weight: 700; }
.fs-root .lab.free.pos { color: var(--pos); font-weight: 800; } .fs-root .lab.free.neg { color: var(--neg); font-weight: 800; }
.fs-root .lab.free.hot { color: var(--hot); font-weight: 800; }
.fs-root .lab.free.board { text-align: left; font-weight: 600; color: var(--ink); background: var(--chip); line-height: 1.5;
  padding: ${px(8)} ${px(14)}; border-radius: ${px(10)}; font-variant-numeric: tabular-nums; white-space: nowrap; }
.fs-root .lab.free.board b { color: var(--accent); }
.fs-root .lab.free.board .bg { display: grid; grid-template-columns: auto auto auto auto auto; column-gap: 0.42em; align-items: baseline; }
.fs-root .lab.free.board .bg > span { white-space: nowrap; }
.fs-root .lab.free.board .bg .r { text-align: right; }
.fs-root .lab.free.board .bg .m { color: var(--accent); font-weight: 700; padding-left: 0.3em; }
.fs-root .lab.free.board .bg .w { color: var(--muted); font-weight: 600; font-size: 0.78em; padding-left: 0.3em; }
.fs-root .lab.free.board .bg .c { grid-column: 1 / -1; margin-top: 0.12em; }
.fs-root .lab.free.mark { font-weight: 800; color: var(--accent); line-height: 1; }
.fs-root .lab.free.chip { font-weight: 700; background: var(--chip); color: var(--chipink); padding: ${px(4)} ${px(11)}; border-radius: 20px; }
.fs-root .lab.free.chip.hot { background: var(--hot); color: #fff; }
.fs-root .fs-br { position: absolute; left: 0; top: 0; pointer-events: none; color: var(--ink2); will-change: transform, opacity; }
.fs-root .fs-br i { position: absolute; top: 0; bottom: 0; width: max(5px, calc(10px * var(--s))); border: 0 solid currentColor;
  border-top-width: max(1.5px, calc(2.6px * var(--s))); border-bottom-width: max(1.5px, calc(2.6px * var(--s))); }
.fs-root .fs-br i.l { left: 0; border-left-width: max(1.5px, calc(2.6px * var(--s))); }
.fs-root .fs-br i.r { right: 0; border-right-width: max(1.5px, calc(2.6px * var(--s))); }
.fs-root .fs-br b { position: absolute; left: 100%; top: 0; transform: translate(0.12em, -42%); font-weight: 800; font-size: ${fpx(25, 11)};
  line-height: 1; white-space: nowrap; color: var(--ink); }
.fs-root .fs-arrow { position: absolute; left: 0; top: 0; width: 1px; height: 1px; overflow: visible; pointer-events: none; }
.fs-root .fs-arrow.accent { color: var(--accent); } .fs-root .fs-arrow.hot { color: var(--hot); } .fs-root .fs-arrow.ink { color: var(--ink2); }
.fs-root .fs-arrow.muted { color: var(--muted); } .fs-root .fs-arrow.pos { color: var(--pos); } .fs-root .fs-arrow.neg { color: var(--neg); }
.fs-root .lab i.dot { display: inline-block; width: 0.78em; height: 0.78em; border-radius: 50%; vertical-align: -0.06em; margin-right: 0.35em; }
.fs-root sub, .fs-root sup, .fs-capslot sub, .fs-capslot sup { font-size: 0.66em; line-height: 0; }

.fs-hud .hdr { position: absolute; left: ${px(46)}; top: ${px(30)}; max-width: 54%; }
.fs-hud .hdr .k { font-size: ${fpx(12.5, 8)}; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase; color: var(--muted); }
.fs-hud .hdr .n { margin-top: ${px(5)}; display: flex; align-items: center; gap: ${px(12)}; min-width: 0; }
.fs-hud .hdr .n b { font-size: ${fpx(27, 12)}; font-weight: 800; letter-spacing: -0.01em; white-space: nowrap; overflow: hidden; min-width: 0; }
.fs-hud .hdr .n b.wrap { white-space: normal; line-height: 1.12; overflow-wrap: normal; }
.fs-hud .hdr .n .f { font-size: ${fpx(27, 12)}; font-weight: 700; color: var(--accent); white-space: nowrap; }
.fs-hud .chipc { font-size: ${fpx(13.5, 8)}; font-weight: 700; padding: ${px(5)} ${px(12)}; border-radius: 20px; background: var(--chip); color: var(--chipink); white-space: nowrap; }
.fs-hud .eq { position: absolute; right: ${px(46)}; top: ${px(34)}; font-size: ${fpx(25, 11)}; font-weight: 700; display: flex; gap: ${px(9)};
  align-items: baseline; transform-origin: 100% 50%; white-space: nowrap; }
.fs-hud .eq .arr { position: relative; display: inline-block; height: 0.62em; margin: 0 ${px(5)}; }
.fs-hud .eq .arr svg { position: absolute; left: 0; top: 0; overflow: visible; }
.fs-hud .eq .arr em { position: absolute; left: 50%; bottom: 100%; transform: translateX(-50%); margin-bottom: 0.14em; white-space: nowrap;
  font-style: normal; font-size: max(8px, 0.5em); font-weight: 600; color: var(--muted); line-height: 1; }
.fs-hud .chips { position: absolute; right: ${px(46)}; top: ${px(84)}; display: flex; flex-direction: column; align-items: flex-end; gap: ${px(8)}; }
.fs-hud .chips div { font-size: ${fpx(14.5, 9)}; font-weight: 700; padding: ${px(6)} ${px(13)}; border-radius: 20px; background: var(--chip); color: var(--chipink); white-space: nowrap; }
.fs-hud .cap { position: absolute; left: 50%; bottom: ${px(44)}; width: ${px(1020)}; margin-left: ${px(-510)}; text-align: center; }
.fs-hud .cap .t, .fs-capslot .t { font-size: ${fpx(26, 13)}; font-weight: 800; letter-spacing: -0.01em; }
.fs-hud .cap .x { margin-top: ${px(7)}; font-size: ${fpx(19.5, 11)}; font-weight: 500; color: var(--ink2); line-height: 1.36; }
.fs-hud .cap .x b, .fs-capslot .x b { font-weight: 700; color: var(--ink); }
.fs-hud .prog { position: absolute; left: 50%; bottom: ${px(12)}; display: flex; gap: ${px(7)}; transform: translateX(-50%); pointer-events: auto; }
.fs-hud .prog span { display: block; padding: ${px(8)} 0; cursor: pointer; }
.fs-hud .prog i { width: max(14px, ${px(40)}); height: max(2px, ${px(4)}); border-radius: 3px; background: var(--line); overflow: hidden; display: block; }
.fs-hud .prog i b { display: block; height: 100%; background: var(--accent); width: 0; }
.fs-hud .note { position: absolute; left: ${px(46)}; bottom: ${px(16)}; font-size: ${fpx(12, 8)}; font-weight: 500; color: var(--muted); max-width: ${px(560)}; }
.fs-hud .intro { position: absolute; left: 0; right: 0; top: ${px(235)}; text-align: center; }
.fs-hud .intro .k { font-size: ${fpx(17, 9)}; font-weight: 700; letter-spacing: 0.2em; text-transform: uppercase; color: var(--muted); }
.fs-hud .intro .n { margin-top: ${px(12)}; font-size: ${fpx(62, 20)}; font-weight: 800; letter-spacing: -0.02em; }
.fs-hud .intro .f { margin-top: ${px(8)}; font-size: ${fpx(40, 15)}; font-weight: 700; color: var(--accent); }
.fs-hud .intro .c { display: inline-block; margin-top: ${px(18)}; font-size: ${fpx(17, 9)}; }
.fs-root.fs-compact .hdr .k, .fs-root.fs-compact .hdr .chipc { display: none; }
.fs-root.fs-compact .hdr .n { margin-top: 0; }
.fs-root.fs-compact .note { max-width: 33%; white-space: normal; line-height: 1.2; }
.fs-capslot { font-family: ${FONT_FAMILY}; color: var(--ink); text-align: center; padding: 10px 14px 4px; -webkit-font-smoothing: antialiased; }
.fs-capslot .t { font-size: 16px; }
.fs-capslot .x { margin-top: 4px; font-size: 14px; font-weight: 500; color: var(--ink2); line-height: 1.42; }
`

let injected: HTMLStyleElement | null = null

/** вставить стили в документ (один раз на страницу) */
export function injectStyles(): void {
  if (injected && injected.isConnected) return
  injected = document.createElement('style')
  injected.id = 'fs-school-style'
  injected.textContent = CSS
  document.head.appendChild(injected)
}

/** дождаться шрифта (не дольше ms): без него первые кадры с подписями «прыгают» */
export async function ensureFont(ms = 2500): Promise<void> {
  injectStyles()
  if (typeof document === 'undefined' || !document.fonts) return
  const load = Promise.all([
    document.fonts.load("800 24px 'FS Onest'"), document.fonts.load("600 20px 'FS Onest'"),
    document.fonts.load("500 20px 'FS Onest'"), document.fonts.load("300 40px 'FS Onest'"),
  ]).then(() => undefined)
  await Promise.race([load, new Promise<void>((r) => setTimeout(r, ms))]).catch(() => undefined)
}
