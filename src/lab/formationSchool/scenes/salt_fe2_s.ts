// FeS (G04, unique.beat magnetTest): общий архетип ionicFromElements + опыт с магнитом. В «реагентах» магнит слева
// тянет к себе кусочек железа (шарики сдвигаются к нему); на «Итоге» магнит над чёрным кусочком сульфида — кусочек на
// месте: это уже не смесь, а новое вещество.
import type { SceneGenerator } from '../engine'
import { buildIonic } from '../archetypes/ionicFromElements'
import type { FreeLabel } from '../engine'

/** подковообразный магнит (SVG): красная дуга, серые полюса; rot — поворот, ° */
const magnetSvg = (rot: number): string =>
  `<svg width="64" height="64" viewBox="0 0 64 64" style="display:block;transform:rotate(${rot}deg)">` +
  '<path d="M14 6 v26 a18 18 0 0 0 36 0 v-26" fill="none" stroke="#d93b3b" stroke-width="12"/>' +
  '<rect x="8" y="2" width="12" height="10" fill="#9aa3b2"/><rect x="44" y="2" width="12" height="10" fill="#9aa3b2"/></svg>'

const gen: SceneGenerator = (S, sc, T) => {
  let mag: FreeLabel | null = null
  return buildIonic(S, sc, T, {
    setup() { mag = S.label('', { size: 16 }) },
    frame(t, c) {
      if (!mag) return
      const pull = T.win(t, 'reactants', 2.4, 3.4, 5.2, 5.8)
      const kFin = T.win(t, 'final', 2.0, 2.6, 4.9, 5.4)
      if (pull > 0) {
        // магнит слева от кусочка железа, полюсами к нему; шарики железа подаются к магниту
        const g = c.react.gm
        mag.html = magnetSvg(-90); mag.x = g[0] - 2.5; mag.y = g[1]; mag.a = pull
        for (const A of [...c.react.metal, c.mM.atom]) A.x -= 0.42 * pull * (1 - Math.min(1, Math.abs(A.y - g[1]) / 2.5))
      } else if (kFin > 0) {
        // над кусочком сульфида: он не двигается
        mag.html = magnetSvg(180); mag.x = c.samplePos[0]; mag.y = c.samplePos[1] + 1.65; mag.a = kFin
      } else mag.a = 0
    },
  })
}
export default gen
