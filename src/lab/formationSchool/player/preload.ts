// Вход каталога в плеер «Как образуется»: всё — dynamic import, в чанк карточки попадают только эти строки.
// preloadFormationSchool — по наведению на кнопку: чанк плеера, движок, сценарий и сцена вещества, шрифт Onest.

export const loadFormationSchoolPlayer = () => import('./FormationSchoolPlayer')

const started = new Set<string>()

export function preloadFormationSchool(id: string): void {
  if (started.has(id)) return
  started.add(id)
  void loadFormationSchoolPlayer().catch(() => undefined)
  void import('../mount').then((m) => m.loadSchoolEntry(id)).catch(() => undefined)
  void import('../engine/styles').then((m) => m.ensureFont()).catch(() => undefined)
}
