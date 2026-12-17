import { useMemo, type ReactNode } from 'react'
import { IonBadge, IonButton, IonChip, IonIcon } from '@ionic/react'
import { motion } from 'framer-motion'
import { checkmark, chevronForward, gift, medicalOutline, heartOutline, leaf, sparkles, trophy } from 'ionicons/icons'
import {
  DAY_BONUS_PTS,
  isComingSoonTask,
  PROGRAM_TASKS,
} from '../../data/program'
import medicationPhoto from '../../assets/modules/medicamentos.webp'
import type { useDailyMedications } from '../../hooks/useDailyMedications'
import { MISSION_PHOTOS } from '../../data/missionPhotos'
import type { ProgramDay, ProgramTaskId } from '../../types'
import type { ProgramUpcomingDayDto, ScoresResponseDto, TodayTaskDto } from '../../services/program/types'
import { useI18n } from '../../i18n/I18nContext'
import { resolveStationSec } from '../../utils/exerciseSteps'
import { nutritionMissionSubtitle } from '../../utils/nutritionMissionSubtitle'
import { TASK_ICONS } from './ui'
import { UpcomingDays } from './UpcomingDays'
import { ExerciseRestNotice } from './ExerciseRestNotice'
import { useMetricsHistory } from '../../hooks/useMetricsHistory'
import { HEALTH_ENABLED } from '../../utils/features'
import { toLocalISODate } from '../../utils/dates'

function ProgramHealthSummary({ date }: { date: string }) {
  const { t, lang } = useI18n()
  const { history } = useMetricsHistory()
  const summary = [
    { code: 'step_count', label: t('Pasos'), unit: '', scale: 1 },
    { code: 'distance_m', label: t('Distancia'), unit: t('km'), scale: 1000 },
    { code: 'activity_kcal', label: t('Energía activa'), unit: t('kcal'), scale: 1 },
    { code: 'sleep_minutes', label: t('Sueño'), unit: t('min'), scale: 1 },
  ].flatMap(metric => {
    const point = history?.metrics.find(series => series.code === metric.code)?.points.find(point => point.date === date)
    return point ? [{ ...metric, value: point.value / metric.scale }] : []
  })
  if (!summary.length) return null
  const number = new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'es-CO', { maximumFractionDigits: 2 })
  return (
    <section className="health-panel" aria-labelledby="program-health-title">
      <h2 id="program-health-title">{t('Bienestar hoy')}</h2>
      <div className="health-chips">
        {summary.map(metric => <IonChip key={metric.code}>{metric.label} · {number.format(metric.value)} {metric.unit}</IonChip>)}
      </div>
    </section>
  )
}

export function TodayView({
  program,
  medicationDay,
  onOpenMedications,
  todayTasks,
  upcoming,
  dayDate,
  rest,
  allDone,
  currentId,
  first,
  programWeek,
  dailyBonusAmount,
  todayBonusAvailable,
  scores,
  onOpenTask,
  onGoEvo,
  onGoChat,
}: {
  program: ProgramDay
  medicationDay?: ReturnType<typeof useDailyMedications>
  onOpenMedications?: () => void
  /** Misiones del día servidas por el backend; sin ellas se usa el plan local. */
  todayTasks?: TodayTaskDto[]
  upcoming?: ProgramUpcomingDayDto[] | null
  dayDate?: string
  rest?: boolean | null
  allDone: boolean
  currentId?: ProgramTaskId
  first: string
  programWeek: number
  /** Monto base real de la regla DAY_BONUS; null/undefined en API previa. */
  dailyBonusAmount?: number | null
  /** "Bonus aún ganable" (server): false = ya otorgado hoy. undefined = API previa. */
  todayBonusAvailable?: boolean
  /** Puntajes reales cargados para Liga/Evo — la burbuja ya no inventa números. */
  scores?: ScoresResponseDto
  onOpenTask: (id: ProgramTaskId) => void
  onGoEvo: () => void
  onGoChat: () => void
}) {
  const { t, lang } = useI18n()

  // La lista viene del backend cuando hay snapshot; si no, del plan local.
  const taskList = useMemo(() => {
    const scheduled = todayTasks?.filter(task => !isComingSoonTask(task.taskCode)
      && (rest !== true || task.taskCode !== 'ejercicio'))
    const localTasks = PROGRAM_TASKS.filter(task =>
      isComingSoonTask(task.id) || (!scheduled && (rest !== true || task.id !== 'ejercicio')),
    ).map(task => ({
      id: task.id,
      title: task.id === 'podcast' && isComingSoonTask(task.id) ? 'Podcast'
        : task.id === 'ejercicio' && isComingSoonTask(task.id) ? 'Ejercicios' : task.title,
      short: t(task.short),
      pts: task.pts,
      done: Boolean(program[task.id]),
      tone: task.tone,
      icon: TASK_ICONS[task.id],
      thumbnailUrl: null,
    }))
    const serverTasks = scheduled?.map((task) => {
        const fallback = PROGRAM_TASKS.find((pt) => pt.id === task.taskCode)
        let shortText = t(task.short || fallback?.short || '')
        if (task.taskCode === 'podcast' && task.content?.title) {
          const durationMin = task.content.durationSecs
            ? Math.round(task.content.durationSecs / 60)
            : null
          shortText = durationMin
            ? `${task.content.title} · ${durationMin} min`
            : task.content.title
        } else if (task.taskCode === 'nut') {
          shortText = nutritionMissionSubtitle(task.content, lang === 'en' ? 'en-US' : 'es-ES') || t('Plan nutricional')
        } else if (task.taskCode === 'ejercicio' && task.content?.title) {
          const seconds = task.content.exercises?.reduce((sum, exercise) => sum + resolveStationSec(exercise), 0)
          shortText = seconds ? `${task.content.title} · ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} min` : task.content.title
        } else if (task.taskCode === 'emocional') {
          shortText = `${t('Estado psicológico')} · ${t('Semana {n}', { n: String(programWeek) })}`
        }

        return {
          id: task.taskCode as ProgramTaskId,
          title: task.title || fallback?.title || task.taskCode,
          short: shortText,
          pts: task.points ?? fallback?.pts ?? 0,
          done: task.status === 'Completed' || Boolean(program[task.taskCode as ProgramTaskId]),
          tone: fallback?.tone ?? 'teal',
          icon: TASK_ICONS[task.taskCode as ProgramTaskId] ?? checkmark,
          thumbnailUrl: task.content?.thumbnailUrl ?? null,
        }
    }) ?? []
    return [...serverTasks, ...localTasks]
  }, [todayTasks, rest, program, programWeek, t, lang])

  const activeCount = taskList.filter(task => !isComingSoonTask(task.id)).length
  const comingSoonLabel = t('Próximamente')
  // --- Cofre del día: verdad del snapshot cuando existe ---
  // `todayBonusAvailable === false` → bonus ya otorgado; `=== true` → aún
  // ganable; `undefined` (API previa) → derivación local legada (allDone).
  const chest = useMemo(() => {
    if (todayBonusAvailable === false) {
      return { done: true, amount: dailyBonusAmount ?? DAY_BONUS_PTS, n: null }
    }
    if (todayBonusAvailable === true) {
      return {
        done: false,
        amount: dailyBonusAmount ?? DAY_BONUS_PTS,
        n: activeCount,
      }
    }
    return { done: allDone, amount: dailyBonusAmount ?? DAY_BONUS_PTS, n: activeCount }
  }, [todayBonusAvailable, dailyBonusAmount, activeCount, allDone])

  // --- Burbuja del AI Health Coach: composición honesta desde los puntajes ---
  const hs = scores?.health_score ?? scores?.healthScore
  const ts = scores?.transformation_score ?? scores?.transformationScore
  const nutrition = hs?.dimensions?.nutrition
  const prevNutrition = hs?.dimensions_previous?.nutrition
  const bodyFat = ts?.detail
    ? (ts.detail['body_fat'] ?? ts.detail['grasa'] ?? ts.detail['% grasa'] ?? ts.detail['Grasa'])
    : undefined

  const aiBubble: ReactNode = useMemo(() => {
    if (nutrition == null) {
      // Sin puntajes reales → invitación genérica sin números (botones intactos).
      return (
        <>
          {first}, {t('cuéntame cómo fue tu semana y reviso tus indicadores contigo.')}
        </>
      )
    }
    let trend = ''
    if (prevNutrition != null) {
      if (nutrition > prevNutrition) {
        trend = t('subió de {prev}% a {cur}%', {
          prev: String(prevNutrition),
          cur: String(nutrition),
        })
      } else if (nutrition < prevNutrition) {
        trend = t('bajó de {prev}% a {cur}%', {
          prev: String(prevNutrition),
          cur: String(nutrition),
        })
      } else {
        trend = t('se mantiene en {cur}%', { cur: String(nutrition) })
      }
    }
    // Segunda oración: índice de grasa SOLO si existe un indicador real en el
    // detail de transformation_score; si no, neutra sin números.
    const bodyLine = bodyFat
      ? t('El índice de grasa está en {pct}%', { pct: String(bodyFat.current) })
      : t('Seguimos monitoreando tu composición corporal.')
    return (
      <>
        {first},{' '}
        <strong>
          {t('tu adherencia nutricional está en {pct}%', { pct: String(nutrition) })}
        </strong>
        .{trend ? ` ${trend}.` : ''} {bodyLine}
      </>
    )
  }, [nutrition, prevNutrition, bodyFat, first, t])

  return (
    <div className="pg-pane">
      {rest === true && <ExerciseRestNotice />}
      <div className="pcards">
        {medicationDay && <IonButton fill="clear" className="pcard pcard-medications" onClick={onOpenMedications}>
          <span className="pcard-medication-content"><img className="pcard-photo" src={medicationPhoto} alt="" />
          <span className="pcard-panel"><span className="pcard-action-icon"><IonIcon icon={medicalOutline} aria-hidden="true" /></span>
          <span className="pcard-copy"><strong>{t('Control de medicamentos')}</strong><small>{medicationDay.isError ? t('No pudimos cargar tus medicamentos') : medicationDay.isLoading ? t('Cargando medicamentos') : medicationDay.scheduled ? t('{done} de {total} tomas del plan', {done:String(medicationDay.recorded), total:String(medicationDay.scheduled)}) : t('Sin tomas programadas para hoy')}</small></span><IonIcon icon={chevronForward} aria-hidden="true" /></span></span>
        </IonButton>}

        {taskList.map((task, i) => {
          const comingSoon = isComingSoonTask(task.id)
          const done = !comingSoon && task.done
          const current = !comingSoon && task.id === currentId
          const status = comingSoon ? `, ${comingSoonLabel}` : done ? t(', completada') : current ? t(', siguiente') : ''
          // "Mediterráneo · 1,800 kcal" → subtítulo a la izquierda, dato a la
          // derecha. Solo se separa cuando el último tramo es una cifra
          // ("8 min", "Semana 12"); si no, el texto va entero al subtítulo.
          const parts = task.short.split(' · ')
          const tail = parts.length > 1 && /\d/.test(parts[parts.length - 1]) ? parts.pop() : null
          const subtitle = parts.join(' · ')
          return (
            <motion.button
              key={task.id}
              type="button"
              className={`pcard${comingSoon ? ' pcard-coming-soon' : ''}${done ? ' done' : ''}${current ? ' current' : ''}`}
              aria-label={`${t(task.title)}${status}`}
              onClick={() => onOpenTask(task.id)}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.04 + i * 0.06, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            >
              <img
                key={task.thumbnailUrl || MISSION_PHOTOS[task.id]}
                className="pcard-photo"
                src={task.thumbnailUrl || MISSION_PHOTOS[task.id]}
                alt=""
                loading="lazy"
                onError={(e) => {
                  const img = e.currentTarget;
                  // La key reinicia el fallback cuando el snapshot renueva la portada.
                  if (img.dataset.fallback) return;
                  img.dataset.fallback = "1";
                  img.src = MISSION_PHOTOS[task.id];
                }}
              />
              <span className={`pcard-flag tone-${task.tone}`}>
                <IonIcon icon={done ? checkmark : task.icon} />
              </span>
              {current && !done && <span className="pcard-next">{t('Siguiente')}</span>}
              <span className="pcard-panel">
                <span className="pcard-action-icon" aria-hidden="true"><IonIcon icon={done ? checkmark : task.icon} /></span>
                <span className="pcard-copy">
                  <strong>{t(task.title)}</strong>
                  {comingSoon
                    ? <IonBadge className="pcard-availability">{comingSoonLabel}</IonBadge>
                    : <small>{done ? t('Completada') : subtitle}</small>}
                </span>
                {!comingSoon && <>
                  <span className="pcard-side">
                    <span className="pcard-pts">+{task.pts} XP</span>
                    {tail && <span className="pcard-meta">{tail}</span>}
                  </span>
                  <IonIcon className="pcard-chevron" icon={chevronForward} aria-hidden="true" />
                </>}
              </span>
            </motion.button>
          )
        })}

        {activeCount > 0 && <motion.div
          className={`pcard pcard-chest${chest.done ? ' done' : ''}`}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.42, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        >
          <span className="pcard-chest-art" aria-hidden="true">
            <IonIcon icon={chest.done ? trophy : gift} />
          </span>
          <span className="pcard-panel">
            <span className="pcard-copy">
              <strong>{chest.done ? t('Bonus del día desbloqueado') : t('Cofre del día')}</strong>
              <small>
                {chest.done
                  ? t('Desbloqueado. Mañana se abre de nuevo.')
                  : allDone ? t('Bonus pendiente de confirmación') : t('Completa las {n} misiones', { n: String(chest.n) })}
              </small>
            </span>
            <span className="pcard-side">
              <span className="pcard-pts">+{chest.amount} XP</span>
            </span>
          </span>
        </motion.div>}
      </div>

      {HEALTH_ENABLED && <ProgramHealthSummary date={dayDate ?? toLocalISODate()} />}
      <UpcomingDays days={upcoming} />

      <div className="pg-encouragement">
        <IonIcon icon={leaf} aria-hidden="true" />
        <div><strong>{t('¡Cada acción cuenta!')}</strong><p>{t('Tu esfuerzo de hoy construye una mejor versión de ti.')}</p></div>
        <IonIcon icon={heartOutline} aria-hidden="true" />
      </div>

      <div className="stitle">{t('AI Health Coach')}</div>
      <div className="ai-wrap pg-ai">
        <div className="pg-ai-head">
          <span className="pg-ai-avatar">
            <IonIcon icon={sparkles} />
          </span>
          <div className="ai-chip">{t('ANÁLISIS SEMANAL · SEMANA {programWeek}', { programWeek: String(programWeek) })}</div>
        </div>
        <div className="ai-bubble">{aiBubble}</div>
        <div className="ai-actions">
          <IonButton className="bt bt-ghost" onClick={onGoEvo}>
            {t('Ver evolución')}
          </IonButton>
          <IonButton className="bt bt-primary" onClick={onGoChat}>
            {t('Hablar con IA')}
          </IonButton>
        </div>
      </div>
    </div>
  )
}
