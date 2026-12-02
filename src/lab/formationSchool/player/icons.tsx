// Значки панели плеера (SVG, цвет — currentColor): в шрифте Onest нет ⏮ ⏯ ✕, а системные рисуют их эмодзи.
type IconName = 'restart' | 'play' | 'pause' | 'replay' | 'fullscreen' | 'exitFullscreen' | 'close'

const PATHS: Record<IconName, string> = {
  restart: 'M6 5v14M19 5.8v12.4a.8.8 0 0 1-1.22.68L9.2 12.68a.8.8 0 0 1 0-1.36l8.58-6.2A.8.8 0 0 1 19 5.8Z',
  play: 'M8 5.6v12.8a.9.9 0 0 0 1.36.77l10.2-6.4a.9.9 0 0 0 0-1.54L9.36 4.83A.9.9 0 0 0 8 5.6Z',
  pause: 'M8.5 5v14M15.5 5v14',
  replay: 'M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v4h4',
  fullscreen: 'M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15',
  exitFullscreen: 'M9 4.5V9H4.5M19.5 9H15V4.5M15 19.5V15h4.5M4.5 15H9v4.5',
  close: 'M6 6l12 12M18 6L6 18',
}
/** закрашенные значки (остальные — линией) */
const FILLED = new Set<IconName>(['play', 'restart'])

export function PlayerIcon({ name }: { name: IconName }) {
  const filled = FILLED.has(name)
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
      <path
        d={PATHS[name]}
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth={name === 'pause' ? 3 : 2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
