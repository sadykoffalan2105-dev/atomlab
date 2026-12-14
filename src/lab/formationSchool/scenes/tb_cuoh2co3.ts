// (CuOH)₂CO₃ (G08, unique.beat malachite): общий архетип exchangeSolution + патина «реквизитом» (ревью Fable О3).
// На «Итоге» справа от стакана с зелёным осадком — старая медная монета: на ней по одному проступают зелёные пятна
// налёта (то же вещество — основный карбонат меди), подпись «патина на меди».
import type { L10n, SceneGenerator } from '../engine'
import { buildExchange } from '../archetypes/exchangeSolution'
import { patinaCoin } from '../acts/props2'
import type { PatinaCoin } from '../acts/props2'

const PATINA: L10n = { ru: 'патина на меди', uz: 'misdagi patina', en: 'patina on copper' }

const gen: SceneGenerator = (S, sc, T) => {
  let coin: PatinaCoin | null = null
  return buildExchange(S, sc, T, {
    setup() { coin = patinaCoin(S, { label: PATINA }) },
    frame(t, c) {
      if (!coin || t < T.at('final')) return
      const b = c.box
      coin.pose({ x: b.x + b.w / 2 + 2.1, y: b.y + 1.0, size: 1.15, t: T.local(t, 'final'), k: T.seg(t, 'final', 1.0, 1.8), green: T.lin(t, 'final', 1.9, 4.3) })
    },
  })
}
export default gen
