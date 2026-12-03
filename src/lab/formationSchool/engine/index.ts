// Публичный API движка для сцен, архетипов, действий и структур: import { … } from '../engine'
export { clamp, lerp, ease, lin, seg, win, pulse, rad, rot3, arc, rng } from './math'
export type { Vec2, Vec3 } from './math'
export {
  EL, SHELLS, RING, CORE_R, CORE_STEP, VAL_R, VAL_PEN_R, COLORS, CSS_VARS, TINTS, tintColor, shellsOf, shellsText, elStyle, elColor, elCss, hexCss, zOf,
} from './palette'
export type { ElementStyle, StageColors } from './palette'
export {
  Stage, Atom, Electron, Stick, Cap, Glow, FreeLabel, AngleArc, Brackets, Arrow, CAP_SIZE, lewisSpec, WORLD_W, DESIGN_W, DESIGN_H, CY_RATIO,
} from './stage'
export type { ArrowTone, AtomMode, AtomOpts, AtomState, CapKind, InnerE, LabelOpts, StageOptions } from './stage'
export { createTimeline } from './timeline'
export type { Timeline, StepSpan } from './timeline'
export { D, lens, pose, gas, electronsOK } from './kit'
export type { Lens, MolSpec } from './kit'
export { rich, richIndices, safeHtml, pick, plainLen } from './richText'
export { eqTokens, chargeOf, stripCoef } from './equation'
export type { EqToken } from './equation'
export { CLASS_NAMES, KICKER } from './hud'
export { FONT_FAMILY, ensureFont, injectStyles } from './styles'
export { P, plural } from './phrases'
export type * from './types'
