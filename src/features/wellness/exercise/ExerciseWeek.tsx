import { useState } from "react";
import { IonIcon } from "@ionic/react";
import {
  barbellOutline,
  bodyOutline,
  calendarClearOutline,
  calendarNumberOutline,
  checkmark,
  checkmarkCircleOutline,
  fitnessOutline,
  flashOutline,
  footstepsOutline,
  leafOutline,
  pauseCircleOutline,
  todayOutline,
  walkOutline,
} from "ionicons/icons";
import { useI18n } from "../../../i18n/I18nContext";
import { DAY_NAMES, DAY_TYPES } from "./exercise-catalog";
import type { ExerciseWeekDay } from "./exercise-week";

const ICON: Record<string, string> = {
  C: walkOutline, F: barbellOutline, M: bodyOutline, P: barbellOutline, L: footstepsOutline,
  J: barbellOutline, R: leafOutline, K: fitnessOutline, H: flashOutline,
};

/** Nombre corto del tipo de día para la celda de la semana. */
const SHORT: Record<string, string> = {
  C: "Cardio", F: "Fuerza", M: "Movilidad", P: "Empuje", L: "Piernas",
  J: "Tirón", R: "Suave", K: "Core", H: "Mixto",
};

/** Qué se trabaja en cada hueco del día (DAY_TYPES), en palabras de la persona. */
const SLOT: Record<string, string> = {
  mob: "movilidad", card: "cardio", cardlow: "cardio suave", cardhi: "cardio por intervalos",
  push: "empuje", pull: "tirón", legs: "piernas", core: "core", str: "estiramientos",
  bal: "equilibrio", breath: "respiración",
};

function weekdayName(iso: string, lang: string, style: "long" | "narrow") {
  const [y, m, d] = iso.split("-").map(Number);
  const text = new Intl.DateTimeFormat(lang, { weekday: style }).format(new Date(y, m - 1, d));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Tu semana: L–D con el ícono y el nombre corto del tipo de día, hoy
 * resaltado y los días hechos con check. Tocar un día explica qué toca.
 */
export function ExerciseWeek({ days, resting }: { days: ExerciseWeekDay[]; resting: boolean }) {
  const { t, lang } = useI18n();
  const [selected, setSelected] = useState(() => days.find((day) => day.today)?.iso ?? days[0]?.iso);
  const day = days.find((item) => item.iso === selected);
  const doneCount = days.filter((item) => item.done).length;

  const detail = (() => {
    if (!day) return null;
    const name = weekdayName(day.iso, lang, "long");
    if (!day.planDay) return { title: name, status: t("Fuera de tu plan de 365 días."), icon: calendarClearOutline };
    if (day.today && resting && !day.done) {
      return { title: name, status: t("Descanso de ejercicio"), icon: pauseCircleOutline };
    }
    const type = day.letter ? DAY_NAMES[day.letter]?.[lang === "en" ? 1 : 0] : undefined;
    const slots = day.letter ? [...new Set(DAY_TYPES[day.letter] ?? [])].map((slot) => t(SLOT[slot] ?? slot)) : [];
    const focus = slots.length
      ? new Intl.ListFormat(lang, { type: "conjunction" }).format(slots)
      : "";
    const status = day.done ? t("Sesión hecha.")
      : day.today ? t("Es tu sesión de hoy.")
        : day.past ? t("Sin sesión registrada. El descanso también cuenta.")
          : t("Día {day} de tu plan.", { day: String(day.planDay) });
    return {
      title: type ? `${name} · ${type}` : name,
      focus: focus ? t("Trabajas {focus}.", { focus }) : undefined,
      status,
      icon: day.done ? checkmarkCircleOutline : day.today ? todayOutline : day.past ? leafOutline : calendarNumberOutline,
    };
  })();

  return (
    <section className="ex-week" aria-labelledby="ex-week-title">
      <div className="ex-section-head">
        <h2 id="ex-week-title">{t("Tu semana")}</h2>
        <span>{t("{done} de 7 hechas", { done: String(doneCount) })}</span>
      </div>
      <div className="ex-week-card">
        <ul className="ex-week-days">
          {days.map((item) => {
            const restToday = item.today && resting && !item.done;
            const short = restToday ? t("Descanso") : item.letter ? t(SHORT[item.letter] ?? item.letter) : "";
            const icon = restToday ? pauseCircleOutline : item.letter ? ICON[item.letter] ?? barbellOutline : calendarClearOutline;
            const state = item.done ? t("hecha") : item.today ? t("hoy") : "";
            const label = [weekdayName(item.iso, lang, "long"), short, state].filter(Boolean).join(", ");
            return (
              <li key={item.iso}>
                <button
                  type="button"
                  className={`ex-week-day${item.today ? " is-today" : ""}${item.done ? " is-done" : ""}${item.iso === selected ? " is-selected" : ""}${item.planDay ? "" : " is-out"}`}
                  aria-pressed={item.iso === selected}
                  aria-label={label}
                  aria-controls="ex-week-detail"
                  onClick={() => setSelected(item.iso)}
                >
                  <span className="ex-week-letter" aria-hidden="true">{weekdayName(item.iso, lang, "narrow")}</span>
                  <span className="ex-week-icon" aria-hidden="true">
                    <IonIcon icon={icon} />
                    {item.done && <span className="ex-week-check"><IonIcon icon={checkmark} /></span>}
                  </span>
                  <span className="ex-week-name" aria-hidden="true" lang={lang}>{short}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {detail && (
          <p id="ex-week-detail" className="ex-week-detail" aria-live="polite">
            <span key={selected}>
              <strong>{detail.title}</strong>
              {detail.focus}
              <span className={day?.done ? "ex-week-status is-done" : "ex-week-status"}>
                <IonIcon icon={detail.icon} aria-hidden="true" />
                {detail.status}
              </span>
            </span>
          </p>
        )}
      </div>
    </section>
  );
}
