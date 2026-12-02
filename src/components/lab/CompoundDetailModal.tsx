import { lazy, Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { primaryReactionForCompound } from '../../chemistry/schoolReactionBank'
import { hasSchoolScenario } from '../../lab/formationSchool/registry.gen'
import { loadFormationSchoolPlayer, preloadFormationSchool } from '../../lab/formationSchool/player/preload'
import { schoolSceneLinkForCompound } from '../../lab/schoolSceneLinks'
import { obtainingMethodsOf, obtainingStepLabLink, type ObtainingLabLink } from '../../lab/obtainingLabLinks'
import { compoundById } from '../../data/compounds'
import { catalogObtainingSteps } from '../../data/catalog/catalogObtaining200'
import { getElementBySymbol } from '../../data/elements'
import { getCompoundLocaleStrings, type CompoundLocaleStrings } from '../../i18n/compoundLocale'
import type { MessageKey } from '../../i18n/useT'
import { useT } from '../../i18n/useT'
import type { CompoundCategory, CompoundDef } from '../../types/chemistry'
import { CanvasErrorBoundary } from '../common/CanvasErrorBoundary'
import { CatalogMoleculeHero } from './CatalogMoleculeHero'
import { FormationCaptions } from './formation/FormationPanel'
import { useFormation } from './formation/useFormation'
import { useDialogFocus } from './useDialogFocus'
import styles from './CompoundDetailModal.module.css'
import formationStyles from './formation/FormationPanel.module.css'

/** Новый плеер «Как образуется» (школьный стиль, src/lab/formationSchool) — чанк грузится только по нажатию. */
const FormationSchoolPlayer = lazy(loadFormationSchoolPlayer)

/** Затемнение во весь экран, пока грузится чанк плеера (не загрузился — клик или Esc закрывают). */
function SchoolPlayerShade({ onClose }: { onClose?: () => void }) {
  return createPortal(
    <div
      aria-hidden="true"
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 400, background: 'rgba(3, 6, 16, 0.72)', cursor: onClose ? 'pointer' : 'progress' }}
    />,
    document.body,
  )
}

const METAL_LIKE = new Set([
  'Li',
  'Na',
  'K',
  'Rb',
  'Cs',
  'Ag',
  'Mg',
  'Ca',
  'Ba',
  'Sr',
  'Zn',
  'Cu',
  'Fe',
  'Al',
  'Pb',
  'Sn',
  'Mn',
  'Ni',
  'Co',
  'Cr',
])

/** Элементы состава в школьном порядке: металлы → неметаллы → кислород. */
function compositionEntries(comp: Record<string, number>): [string, number][] {
  return Object.entries(comp)
    .filter(([, n]) => n > 0)
    .sort(([a], [b]) => {
      const am = METAL_LIKE.has(a)
      const bm = METAL_LIKE.has(b)
      if (am !== bm) return am ? -1 : 1
      if (a === 'O') return 1
      if (b === 'O') return -1
      return a.localeCompare(b)
    })
}

function formatComposition(comp: Record<string, number>): string {
  return compositionEntries(comp)
    .map(([sym, n]) => `${sym}×${n}`)
    .join(', ')
}

/** Относительная молекулярная масса Mr по составу (null, если элемент не найден). */
function relativeMolecularMass(entries: readonly (readonly [string, number])[]): number | null {
  let sum = 0
  for (const [sym, n] of entries) {
    const el = getElementBySymbol(sym)
    if (!el || !Number.isFinite(el.atomicMass)) return null
    sum += el.atomicMass * n
  }
  return sum > 0 ? sum : null
}

function formatMr(mr: number, locale: string): string {
  return mr.toLocaleString(locale === 'en' ? 'en-US' : 'ru-RU', { maximumFractionDigits: 2 })
}

function kindKey(category: CompoundCategory): MessageKey {
  const m: Record<CompoundCategory, MessageKey> = {
    oxide: 'category.kind.oxide',
    acid: 'category.kind.acid',
    base: 'category.kind.base',
    salt: 'category.kind.salt',
    other: 'category.kind.other',
  }
  return m[category] ?? 'category.kind.other'
}

/** Модалка поверх шапки приложения (z-index 80) и любых stacking-контекстов страницы. */
export function DetailModalPortal({ children }: { children: ReactNode }) {
  if (typeof document === 'undefined') return <>{children}</>
  return createPortal(children, document.body)
}

/** Плитки состава: Mr + элементы с числом атомов. */
export function CompositionTiles({
  entries,
  locale,
  ariaLabel,
}: {
  entries: readonly (readonly [string, number])[]
  locale: string
  ariaLabel: string
}) {
  const mr = relativeMolecularMass(entries)
  return (
    <ul className={styles.compTiles} aria-label={ariaLabel}>
      {mr != null ? (
        <li className={`${styles.compTile} ${styles.compTileAccent}`}>
          <span className={styles.compTileValue}>{formatMr(mr, locale)}</span>
          <span className={styles.compTileLabel}>
            M<sub>r</sub>
          </span>
        </li>
      ) : null}
      {entries.map(([sym, n]) => {
        const el = getElementBySymbol(sym)
        return (
          <li key={sym} className={styles.compTile} title={el ? `${el.z} · ${sym}` : sym}>
            <span className={styles.compTileValue}>
              {el ? <span className={styles.cpkDot} style={{ background: `#${el.cpkHex}` }} aria-hidden /> : null}
              {sym}
              <span className={styles.compTileCount}>×{n}</span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}

export function CloseIconButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" className={styles.close} onClick={onClick} aria-label={label}>
      <span className={styles.closeIcon} aria-hidden />
    </button>
  )
}

/** «Открыть в лаборатории →» у шага получения: реактор с этой реакцией (mr= / reaction= / eq=). */
function ObtainingLabButton({ link, equation, t }: { link: ObtainingLabLink | null; equation: string; t: ReturnType<typeof useT>['t'] }) {
  if (!link) return null
  return (
    <Link
      className={styles.obtainingLab}
      to={link.href}
      data-obt-lab={link.kind}
      data-obt-animated={link.animated ? '1' : undefined}
      aria-label={t('compound.obtLab.aria', { equation })}
      title={link.kind === 'mr' ? t('compound.obtLab.balance') : undefined}
    >
      {t('compound.obtLab.open')}
      <span className={styles.btnArrow} aria-hidden>
        →
      </span>
    </Link>
  )
}

/** Фокус в диалог при открытии и возврат фокуса при закрытии. */
export function CompoundDetailModal({
  compoundId,
  onClose,
  onOpenSchoolReaction,
}: {
  compoundId: string | null
  onClose: () => void
  /** Перейти к карточке реакции в каталоге «Реакции». */
  onOpenSchoolReaction?: (reactionId: string) => void
}) {
  const { locale, t } = useT()

  const detail = useMemo((): { compound: CompoundDef; loc: CompoundLocaleStrings } | 'missing' | null => {
    if (!compoundId) return null
    const compound = compoundById[compoundId]
    if (!compound) return 'missing'
    return { compound, loc: getCompoundLocaleStrings(compound, locale, t) }
  }, [compoundId, locale, t])

  const schoolRx = useMemo(
    () => (compoundId ? primaryReactionForCompound(compoundId) : undefined),
    [compoundId],
  )
  // Реакция школьной сцены вещества и ссылка в лабораторию (первые 10 веществ 7 класса — реакция их
  // сцены; остальные — предпочтительная реакция банка). hasScene — кнопка зовёт смотреть анимацию.
  const sceneLink = useMemo(() => (compoundId ? schoolSceneLinkForCompound(compoundId) : null), [compoundId])
  const rxBankId = sceneLink ? sceneLink.bankId : (schoolRx?.id ?? null)

  useEffect(() => {
    if (compoundId == null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [compoundId, onClose])

  // Ссылки «Открыть в лаборатории» для каждого шага «Этапов получения» (единственный рецепт — тоже шаг).
  const stepLinks = useMemo(() => {
    if (!compoundId || !detail || detail === 'missing') return [] as { link: ObtainingLabLink | null; equation: string }[]
    return obtainingMethodsOf(compoundId).map((m) => ({ link: obtainingStepLabLink(compoundId, m.equation), equation: m.equation }))
  }, [compoundId, detail])

  const cardRef = useDialogFocus(compoundId != null)
  // «Как образуется»: модель строения в 3D карточки (частицы → заряды / валентности → сборка → готово).
  const formation = useFormation(detail && detail !== 'missing' ? compoundId : null)
  // У веществ со школьным сценарием «▶ Как образуется» открывает новый плеер (оверлей); у остальных — показ выше.
  const schoolFormation = compoundId != null && hasSchoolScenario(compoundId)
  const [playerFor, setPlayerFor] = useState<string | null>(null)
  const [playerCard, setPlayerCard] = useState(compoundId)
  if (playerCard !== compoundId) {
    // другая карточка или карточка закрыта — плеер не открывается сам при следующем показе
    setPlayerCard(compoundId)
    setPlayerFor(null)
  }
  const playerOpen = playerFor != null && playerFor === compoundId
  const closePlayer = useCallback(() => setPlayerFor(null), [])

  const titleId = 'compound-detail-title'

  if (compoundId == null) return null

  if (detail === 'missing') {
    return (
      <DetailModalPortal>
        <div className={styles.backdrop} role="presentation" onClick={onClose}>
          <div
            ref={cardRef}
            tabIndex={-1}
            className={`${styles.card} ${styles.cardFallback}`}
            data-app-night=""
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            onClick={(e) => e.stopPropagation()}
          >
            <header className={styles.headFallback}>
              <p id={titleId} className={styles.nameFallback}>
                {t('compound.notFound')}
              </p>
              <CloseIconButton onClick={onClose} label={t('element.close')} />
            </header>
          </div>
        </div>
      </DetailModalPortal>
    )
  }

  if (!detail) return null

  const { compound: c, loc } = detail
  const kind = t(kindKey(c.category))
  const entries = compositionEntries(c.composition)

  return (
    <DetailModalPortal>
      <div className={styles.backdrop} role="presentation" onClick={onClose}>
        <div
          ref={cardRef}
          tabIndex={-1}
          className={styles.card}
          data-category={c.category}
          // Карточка тёмная в обеих темах (жёсткий тёмный фон и 3D): внутри — ночные токены, иначе в
          // светлой теме заголовок вещества и заголовки разделов были тёмными на тёмном.
          data-app-night=""
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          onClick={(e) => e.stopPropagation()}
        >
          <header className={styles.head}>
            <div className={styles.formulaPlate}>
              <h2 id={titleId} className={styles.formula}>
                {c.formulaUnicode}
              </h2>
            </div>
            <div className={styles.headTitle}>
              <p className={styles.name}>{loc.name}</p>
            </div>
            <div className={styles.headChips}>
              <span className={styles.kind}>
                <span className={styles.kindDot} aria-hidden />
                {kind}
              </span>
            </div>
            <div className={styles.headActions}>
              <CloseIconButton onClick={onClose} label={t('element.close')} />
            </div>
          </header>

          <div className={styles.body}>
            <div className={styles.textCol}>
              <section className={styles.section}>
                <h3 className={styles.metaLabel}>{t('compound.about')}</h3>
                <p className={styles.description}>{loc.description}</p>
              </section>

              <section className={styles.section}>
                <h3 className={styles.metaLabel}>{t('compound.facts')}</h3>
                <dl className={styles.factsBlock}>
                  <div className={styles.factsRow}>
                    <dt className={styles.factsDt}>{t('compound.factsSource')}</dt>
                    <dd className={styles.factsDd}>{loc.facts.source}</dd>
                  </div>
                  <div className={styles.factsRow}>
                    <dt className={styles.factsDt}>{t('compound.factsUsage')}</dt>
                    <dd className={styles.factsDd}>{loc.facts.usage}</dd>
                  </div>
                  <div className={styles.factsRow}>
                    <dt className={styles.factsDt}>{t('compound.factsImportance')}</dt>
                    <dd className={styles.factsDd}>{loc.facts.importance}</dd>
                  </div>
                </dl>
              </section>

              <section className={styles.section}>
                <h3 className={styles.metaLabel}>{t('compound.obtainingSteps')}</h3>
                {loc.obtainingSteps.length > 1 ? (
                  <ol className={styles.obtainingSteps}>
                    {loc.obtainingSteps.map((s, i) => (
                      <li key={s.step} className={styles.obtainingStep}>
                        <span className={styles.obtainingEq}>{s.equation}</span>
                        {s.note ? <span className={styles.obtainingNote}>{s.note}</span> : null}
                        <ObtainingLabButton link={stepLinks[i]?.link ?? null} equation={s.equation} t={t} />
                      </li>
                    ))}
                  </ol>
                ) : (
                  <div className={styles.labExampleWrap}>
                    <p className={styles.labExample} aria-label={t('compound.labExampleAria')}>
                      {catalogObtainingSteps(c.id)?.recipeRu ?? loc.laboratoryRecipe}
                    </p>
                    <ObtainingLabButton link={stepLinks[0]?.link ?? null} equation={stepLinks[0]?.equation ?? ''} t={t} />
                  </div>
                )}
              </section>

              {sceneLink || schoolRx ? (
                <section className={styles.section}>
                  <h3 className={styles.metaLabel}>{t('compound.schoolReaction')}</h3>
                  <div className={styles.schoolRx}>
                    <p className={styles.schoolRxEq}>
                      {sceneLink
                        ? locale === 'en'
                          ? sceneLink.equationEn
                          : sceneLink.equationRu
                        : locale === 'en'
                          ? schoolRx?.equationEn
                          : schoolRx?.equationRu}
                    </p>
                    {onOpenSchoolReaction && rxBankId ? (
                      <button
                        type="button"
                        className={styles.schoolRxBtn}
                        aria-label={t('compound.schoolReactionAria')}
                        onClick={() => onOpenSchoolReaction(rxBankId)}
                      >
                        {t('compound.openInReactions')}
                        <span className={styles.btnArrow} aria-hidden>
                          →
                        </span>
                      </button>
                    ) : null}
                    {sceneLink ? (
                      <Link
                        className={styles.schoolRxBtn}
                        to={sceneLink.href}
                        data-rx-lab-link={sceneLink.bankId ?? 'eq'}
                        data-rx-scene={sceneLink.hasScene ? '1' : undefined}
                      >
                        {sceneLink.hasScene ? t('compound.watchFormation') : t('catalog.rx.openLab')}
                        <span className={styles.btnArrow} aria-hidden>
                          →
                        </span>
                      </Link>
                    ) : null}
                  </div>
                </section>
              ) : null}

              <section className={styles.section}>
                <h3 className={styles.metaLabel}>{t('compound.synthConditions')}</h3>
                <dl className={styles.synthConditions}>
                  <div className={styles.synthRow}>
                    <dt className={styles.synthDt}>{t('compound.temp')}</dt>
                    <dd className={styles.synthDd}>{loc.synthesisConditions.temperature ?? '—'}</dd>
                  </div>
                  <div className={styles.synthRow}>
                    <dt className={styles.synthDt}>{t('compound.pressure')}</dt>
                    <dd className={styles.synthDd}>{loc.synthesisConditions.pressure ?? '—'}</dd>
                  </div>
                  <div className={styles.synthRow}>
                    <dt className={styles.synthDt}>{t('compound.catalyst')}</dt>
                    <dd className={styles.synthDd}>{loc.synthesisConditions.catalyst ?? '—'}</dd>
                  </div>
                  <div className={styles.synthRow}>
                    <dt className={styles.synthDt}>{t('compound.equipment')}</dt>
                    <dd className={styles.synthDd}>{loc.synthesisConditions.equipment ?? '—'}</dd>
                  </div>
                </dl>
              </section>
            </div>
            <div className={styles.previewCol}>
              <div className={styles.previewWrap} aria-label={t('compound.preview3d')}>
                {/* пока открыт плеер, 3D карточки не рисуется: один WebGL-контекст на экране, без двойной нагрузки */}
                {playerOpen ? null : <CatalogMoleculeHero compoundId={compoundId} formation={formation} />}
                <span className={styles.previewBadge} aria-hidden>
                  3D
                </span>
              </div>
              {schoolFormation ? (
                <button
                  type="button"
                  className={formationStyles.playBtn}
                  onClick={() => setPlayerFor(compoundId)}
                  onPointerEnter={() => preloadFormationSchool(compoundId)}
                  aria-haspopup="dialog"
                  data-formation-school-play=""
                >
                  {t('compound.formationSchool.play')}
                </button>
              ) : (
                <FormationCaptions compoundId={compoundId} control={formation} locale={locale} obtainingSection={t('compound.obtainingSteps')} />
              )}
              <section className={styles.section}>
                <h3 className={styles.metaLabel}>{t('compound.composition')}</h3>
                <CompositionTiles
                  entries={entries}
                  locale={locale}
                  ariaLabel={formatComposition(c.composition)}
                />
              </section>
            </div>
          </div>
        </div>
      </div>
      {playerOpen ? (
        <CanvasErrorBoundary maxAutoRetry={0} fallback={<SchoolPlayerShade onClose={closePlayer} />}>
          <Suspense fallback={<SchoolPlayerShade />}>
            <FormationSchoolPlayer id={compoundId} onClose={closePlayer} />
          </Suspense>
        </CanvasErrorBoundary>
      ) : null}
    </DetailModalPortal>
  )
}
