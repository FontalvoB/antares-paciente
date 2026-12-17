import { IonIcon } from "@ionic/react";
import { chevronForward } from "ionicons/icons";
import { motion, useTransform } from "framer-motion";
import type { MotionValue } from "framer-motion";
import { useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { useMotionPrefs } from "../../../hooks/useMotionPrefs";
import { useI18n } from "../../../i18n/I18nContext";
import { VITAL_TAB_IDS, VITAL_TABS } from "./vital-metrics-ui";
import { VITAL_METRICS } from "./vitals-store";

interface Slot { left: number; right: number }

/**
 * Barra de mediciones. El indicador es una copia de la barra en índigo recortada
 * por `position`: se mueve con el dedo y el texto cambia de color justo donde pasa.
 * No usa IonSegment porque su indicador no admite una posición continua.
 * Al final, fuera del tablist, el peso es un enlace a Salud: donde estaba su tab.
 */
export function VitalsTabs({ active, position, onSelect, onOpenWeight }: {
  active: number;
  position: MotionValue<number>;
  onSelect: (index: number) => void;
  onOpenWeight?: () => void;
}) {
  const { t, lang } = useI18n();
  const { reducedMotion } = useMotionPrefs();
  const bar = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const [slots, setSlots] = useState<Slot[]>([]);

  useLayoutEffect(() => {
    const measure = () => setSlots(tabs.current.map(tab => ({
      left: tab?.offsetLeft ?? 0, right: (tab?.offsetLeft ?? 0) + (tab?.offsetWidth ?? 0),
    })));
    measure();
    if (typeof ResizeObserver === "undefined" || !list.current) return;
    const observer = new ResizeObserver(measure);
    observer.observe(list.current);
    return () => observer.disconnect();
  }, [lang]);

  const clipPath = useTransform(position, at => {
    const from = slots[Math.max(0, Math.min(slots.length - 1, Math.floor(at)))];
    const to = slots[Math.max(0, Math.min(slots.length - 1, Math.ceil(at)))];
    if (!from || !to) return "inset(0 100% 0 0)";
    const mix = at - Math.floor(at);
    const left = from.left + (to.left - from.left) * mix;
    const right = from.right + (to.right - from.right) * mix;
    return `inset(0 calc(100% - ${right}px) 0 ${left}px round 999px)`;
  });

  // El tab elegido queda centrado y deja ver sus vecinos.
  const settled = useRef(false);
  useLayoutEffect(() => {
    const slot = slots[active];
    const node = bar.current;
    if (!slot || !node) return;
    const left = (slot.left + slot.right - node.clientWidth) / 2;
    node.scrollTo?.({ left, behavior: settled.current && !reducedMotion ? "smooth" : "auto" });
    settled.current = true;
  }, [active, slots, reducedMotion]);

  function onKeyDown(event: KeyboardEvent) {
    const last = VITAL_TAB_IDS.length - 1;
    const next = event.key === "ArrowRight" ? Math.min(last, active + 1)
      : event.key === "ArrowLeft" ? Math.max(0, active - 1)
        : event.key === "Home" ? 0 : event.key === "End" ? last : null;
    if (next === null) return;
    event.preventDefault();
    onSelect(next);
    tabs.current[next]?.focus({ preventScroll: true });
  }

  return (
    <div className="wv-tabs">
      <div className="wv-tabs-bar" ref={bar} data-no-pager>
        <div className="wv-tabs-list" ref={list}>
          <div className="wv-tabs-group" role="tablist" aria-label={t("Mediciones")} onKeyDown={onKeyDown}>
          {VITAL_TAB_IDS.map((id, index) => (
            <button key={id} type="button" role="tab" id={`wv-tab-${id}`} data-metric={id} className="wv-tab"
              ref={node => { tabs.current[index] = node; }}
              aria-selected={index === active} aria-controls="wv-panel" tabIndex={index === active ? 0 : -1}
              aria-label={t(VITAL_METRICS[id].label)}
              onClick={() => onSelect(index)}>
              <IonIcon icon={VITAL_TABS[id].icon} aria-hidden="true" />
              <span>{t(VITAL_TABS[id].short)}</span>
            </button>
          ))}
          </div>
          {onOpenWeight && (
            <button type="button" className="wv-tab wv-tab-out" data-metric="weight"
              aria-label={t("Peso: está en Salud")} onClick={onOpenWeight}>
              <IonIcon icon={VITAL_TABS.weight.icon} aria-hidden="true" />
              <span>{t(VITAL_TABS.weight.short)}</span>
              <IonIcon className="wv-tab-out-go" icon={chevronForward} aria-hidden="true" />
            </button>
          )}
          <motion.div className="wv-tabs-ink" aria-hidden="true" style={{ clipPath }}>
            {VITAL_TAB_IDS.map(id => (
              <span key={id} className="wv-tab">
                <IonIcon icon={VITAL_TABS[id].icon} />
                <span>{t(VITAL_TABS[id].short)}</span>
              </span>
            ))}
          </motion.div>
        </div>
      </div>
    </div>
  );
}
