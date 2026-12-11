# Reestructuración de Inicio — especificación de diseño

> Estado: **spec para implementar** (Codex Sol). Autor: agente de diseño UI/UX. Fecha: 2026-12-11.
> Alcance: `src/features/wellness/home/**` y los puntos de contacto que se listan. No cambia endpoints del backend.
> Estilo: Perla Viva (lavanda, violeta suave y la Perla de Vita). Tokens: `src/theme/variables.css` (`--aw-*`) y `home-v2.css` (`--hm2-*`).
> Nota: la skill `ionic-theme` describe una paleta navy (`#142855`) que ya no está vigente en Inicio. La fuente de verdad es `variables.css` (`--ion-color-primary: #5052d4`, `--aw-iris*`). No se inventan hex nuevos.

---

## 0. Hallazgos verificados que condicionan el diseño

| Tema | Qué existe hoy (verificado en código) | Consecuencia para el diseño |
|---|---|---|
| Suplementos | `SupplementsSheet` (+ `SupplementRegisterSheet`) sobre `productType: "supplement"` del módulo de medicamentos. `useSupplementsToday()` devuelve `null` si el módulo no está habilitado o si el dato no llegó. | (a) **reutiliza** `SupplementsSheet`. |
| "Producto para adelgazar" | **No existe** un tipo de producto de ese nombre (`MedicationProductType = "medication" \| "vitamin" \| "supplement"`). El objetivo verificado sale de `verifiedPlanGoal()` → `GOAL_LABEL.bajar = "Bajar de peso"`. | Solo cambia la **etiqueta**. El destino sigue siendo `SupplementsSheet`. |
| Síntomas | Flujo real de reporte: `PatientMedicationEffects` → `EffectForm` → `reportMyEffect()` (`POST /api/v1/me/medications/effects`), con **`treatmentId: string \| null`**: no exige medicamento. Requiere `useMedicationCapabilities().canManage`. Hoy solo se llega por Medicamentos ▸ pestaña "effects". El cierre del día (`wellness-checkin`) también tiene chips de síntomas (`SYMPTOMS`), pero solo se guarda **una vez por día**. | (b) **crear** una hoja en Inicio que reutilice `EffectForm`. Si no se permite, cae al cierre del día. |
| Contacto de emergencia | `EmergencyContactSection` ya acepta `headingId` y `onSaved` ("cerrar la hoja de Inicio"), guarda con `updateMyPatientProfile` y muestra su propio toast. Los datos se leen en `user.fam1Nombre`/`fam1Cel`. | (c) **crear** solo la envoltura `IonModal`. El formulario ya existe. |
| Peso | `POST /api/v1/program/me/weight` es **`[Authorize(Roles="Admin")]` a propósito** (`ProgramController.cs:1176`, `WeightAuthorizationTests`). `useCanRecordWeight` lo refleja, así que `WeightRecordModal` **no** es un flujo de paciente. El paciente registra peso en el **cierre del día** (`weightKg` en la hoja de medidas). Viaja al Motor (`sendMotorClosure` → `Motor365DailyLog.WeightKg`) y **no** se proyecta a `clinical_measurements`. | (d) El registro del paciente pasa por el cierre del día, con un hint que abre la hoja de medidas. Si el día ya está cerrado, no se puede registrar más peso hoy. **Gap de backend** en §4. |
| IMC | `computeBmi(kg, m)` en `utils/body-composition.ts`. `useMyMetricsHistory(["weight"])` (`GET /api/v1/me/metrics-history`, self-service) trae `heightCm` y la serie clínica de peso. `motor.day.sync.logs[]` trae `weightKg` de los cierres (Inicio pide `historyDays = 28`). `BodyProfilePage` tiene la escala del IMC (`bp-bmi-*`, 15–35, banda 18,5–24,9), pero la ruta `body` está **retirada** (`retiredNavigation.test`). | (d) Un mini resumen del IMC **calculado en cliente** con datos reales. No se enlaza a `body`, `avatar` ni `health-accessory`. |
| Bolsa "Hoy te queda" | `bagArt` (`assets/explore/bag.webp`, el mismo arte de "Metas"/`goal`) abre `HomeRemaining`, que muestra los **pasos pendientes del protocolo de hoy**. La pestaña "Cofre" usa `giftOutline` (recompensas). | Usar un icono de **lista de pendientes**: `checkboxOutline`. No usar regalo ni cofre. |
| Divulgación de IA | `home-v3-header.test.tsx` ("Vita se identifica como agente de salud con IA") y el e2e `awa-214-221-home-v3.mjs:175` comprueban el subtítulo. Es la divulgación de AWA-221, no decoración. | La identidad de IA **no puede vivir solo** en una burbuja que se oculta. Va una etiqueta **"IA"** fija en la Perla y en su `aria-label` (§2.1). |

---

## 1. Nuevo orden vertical de Inicio

```
┌───────────────────────────────────────────────┐
│ [▦]  🔥 12  ◆ 340            [✉] [🔔]           │  toolbar (sin cambios)
│                                               │
│ Buenos días,                       ╭─────╮    │  1. HEADER corto
│ Mauricio                           │ ◯   │    │     solo saludo + Perla (más pequeña)
│                                    ╰─IA──╯    │     etiqueta "IA" fija en la Perla
│  ╭──────────────────────────────╮▲            │
│  │ Vita                       ✕ │             │  burbuja de cómic (temporal,
│  │ Tu siguiente paso de hoy es  │             │  flota encima, sin mover nada)
│  │ tu sesión de ejercicio.      │             │
│  ╰──────────────────────────────╯             │
├───────────────────────────────────────────────┤
│ [ Pregúntale a Vita…                    🎤 ]  │  2. VitaEntry (compositor, sin cambios)
├───────────────────────────────────────────────┤
│ Para ahora                         Ver todo   │  3. PARA AHORA (4 acciones, en flujo,
│ ╭───────────────────────────────────────────╮ │     siempre visibles, sin carrusel)
│ │   🌿         🌡         📞         ⚖       │ │
│ │Registrar  Registrar  Contacto de Registrar│ │
│ │suplementos síntomas  emergencia   peso    │ │
│ │2 tomas hoy            Ana        IMC 27,4 │ │
│ ╰───────────────────────────────────────────╯ │
├───────────────────────────────────────────────┤
│ ╭───────────────────────────────────────────╮ │  4. TU PLAN DE BIENESTAR (suave)
│ │ ⚑ Día 8 de 365  Semana 2 de 53        ☑④  │ │     ☑ = "Hoy te queda" (antes bolsa)
│ │ Tu plan de bienestar           ╭────╮     │ │
│ │ Plan del Motor 365             │0/5 │     │ │
│ │                                ╰────╯     │ │
│ │  (◯)   (◯)   (◯)   (◯)   (◯)              │ │     sin Agua/Kcal
│ │ Ejerc. Dieta Vital. Emoc. Cofre           │ │
│ │        [ Continuar mi plan → ]            │ │
│ ╰───────────────────────────────────────────╯ │
│ ╭───────────────────────────────────────────╮ │  4b. HOY EN NÚMEROS (nuevo, fuera del plan)
│ │ 💧 Agua  —/2,5 L ▁▁▁  │ 🔥 Kcal —/1.750 ▁ ›│ │     pulsable → Nutrición ▸ Hoy
│ ╰───────────────────────────────────────────╯ │
│ Tu Progreso ………………………… (sin cambios)          │
│ Jueves 11 de diciembre · Día 8                │
├───────────────────────────────────────────────┤
│ (tarjeta de generación del plan, si aplica)   │  5. Generación (sin cambios)
├───────────────────────────────────────────────┤
│ Explora                                       │  6. EXPLORA (sube, antes de Comunidad)
│ [foto][foto][foto] →                          │
├───────────────────────────────────────────────┤
│ 👥 Comunidad                                  │  7. COMUNIDAD al fondo
│ Próximos eventos de clubes …                  │     (eventos + publicación + "Ir a
│ [publicación con foto]                        │      Comunidad")
│ Ir a Comunidad →                              │
└───────────────────────────────────────────────┘
```

Orden en `WellnessHome.tsx` dentro de `.hm2-inner`: `header` → `VitaEntry` → `HomeQuickActions` → `wh-generation-status` (live region, sin cambios) → `.hm2-plan-region` → `generationCard` → `HomeExploreRail` → `HomeCommunitySection`.

**Stagger de entrada (`card(n)` de `useHomeEntrance`)**: Para ahora `card(1)` (una sola superficie), plan `card(2)`, generación `card(3)`, Explora `card(4 + index)`, Comunidad `card(9)`. El tope de 300 ms ya existe en `CARD_STAGGER_MAX_S`.

---

## 2. Cambios por sección

### 2.1 Header corto y burbuja de cómic de Vita

#### Archivos

| Archivo | Acción |
|---|---|
| `home/WellnessHome.tsx` | Quitar `<p className="hm2-greeting-sub">`. Nuevo `.hm2-head-row` que envuelve el `h1` y `HomeVitaCloud`. Extraer `overlayOpen` (ver abajo). |
| `home/HomeVitaCloud.tsx` | Rehacer: la Perla, la etiqueta "IA" y `<HomeVitaBubble>` en lugar del texto en columna. **Se elimina el skeleton** de carga. |
| `home/HomeVitaBubble.tsx` | **Nuevo.** La burbuja de cómic (presentación pura). |
| `home/useVitaBubbleSchedule.ts` | **Nuevo.** Cuándo aparece y desaparece la burbuja. Lógica pura y testeable con timers falsos. |
| `home/usePinnedAbove.ts` | **Reconvertir** en `useInScrollView.ts`: devuelve `entry.isIntersecting` del header dentro del scroll de `IonContent`. Mantener el patrón de `getScrollElement()`. Lo usa la burbuja y deja de usarlo "Para ahora". |
| `home/home-v2.css` | Reemplazar los bloques `.hm2-greeting*`, `.hm2-vita`, `.hm2-hero-orb`, `.hm2-cloud*` (CSS en §2.1.4). |
| `home/useHomeVitaIntro.ts` | Sin cambios de lógica. Su `show` alimenta el primer contenido de la burbuja. |
| `home/vita-cloud-store.ts` | Sin cambios. Descartar con ✕ o con deslizamiento sigue llamando a `dismiss(id)` (oculta la sugerencia el resto del día). |

En `WellnessHome.tsx`, extraer el booleano que hoy va inline en `useHomeVitaIntro(…)`:

```ts
const overlayOpen = Boolean(inboxOpen || notificationsOpen || exploreOpen || shortcutsOpen || remainingOpen
  || supplementsOpen || symptomsOpen || emergencyOpen || weightOpen
  || vita.expanded || voiceOpen || panicOpen || vitaWelcomePending);
```

Úsalo en `useHomeVitaIntro(planOwner, lang, overlayOpen, startHomeVoice)` y pásalo a `HomeVitaCloud` como `blocked={overlayOpen || screen !== "home"}`. `screen` sale de `useApp()`.

#### 2.1.1 JSX

```tsx
// WellnessHome.tsx — dentro de <header className="hm2-header">
<div className="hm2-toolbar">…sin cambios…</div>
<div className="hm2-head-row" ref={headRef}>
  <motion.h1 className="hm2-greeting" {...entrance.greeting}>{greeting}</motion.h1>
  <HomeVitaCloud
    suggestion={suggestion}
    loading={today.status === "loading"}
    expanded={vita.expanded}
    onOpen={askVita}
    onDismiss={suggestion && suggestion.id !== "ask" ? () => dismiss(suggestion.id) : undefined}
    intro={showVoiceIntro ? { text: introText, startVoice: startHomeVoice } : undefined}
    activeCallLabel={voiceOpen && voiceMinimized ? callLabel || t("Conectando con Vita…") : undefined}
    blocked={overlayOpen || screen !== "home"}
    inView={headInView}            // useInScrollView(contentRef, headRef)
    delay={entrance.cloudDelay}
  />
</div>
```

```tsx
// HomeVitaCloud.tsx — estructura nueva (la lógica de la Perla, press/release, greet, la llamada y el rebote se conserva)
<>
  {/* entrada: initial/animate/transition (con delay) que hoy tiene .hm2-vita */}
  <motion.div className="hm2-hero-orb" {...entranceMotion}>
   <motion.div className="hm2-orb-bounce" animate={orb}>   {/* rebote separado de la entrada */}
    {/* ondas de llamada y VitaPearl: sin cambios */}
    <span className="hm2-ai-tag" aria-hidden="true">{t("IA")}</span>
    <IonButton fill="clear" className="hm2-hero-orb-action" onClick={openVita}
      aria-label={t("Abrir Vita, tu agente de salud con IA")}
      aria-haspopup="dialog" aria-expanded={expanded} …handlers sin cambios… />
  </motion.div>
  <AnimatePresence>
    {bubble.visible && content && (
      <HomeVitaBubble
        key={content.key}
        name={t("Vita")}
        text={content.text}
        action={content.action}          // "Hablar con Vita" | "Restaurar llamada" | undefined
        live={content.kind === "call"}
        onOpen={content.open}
        onDismiss={content.kind === "call" ? undefined : dismissBubble}
        onHold={bubble.hold}             // (true|false) pausa el temporizador de ocultar
        reducedMotion={reducedMotion}
      />
    )}
  </AnimatePresence>
  <span className="wl-sr-only" aria-live="polite">{announcement}</span>
</>
```

(`.hm2-orb-bounce { position: absolute; inset: 0; }` envuelve las ondas, la Perla, el tag y el botón; cierra su `</motion.div>` antes del `</motion.div>` del orbe.)

```tsx
// HomeVitaBubble.tsx
<motion.div className="hm2-bubble" data-live={live || undefined}
  drag={onDismiss ? "x" : false} dragSnapToOrigin dragElastic={0.5} dragMomentum={false}
  onDragEnd={/* mismo umbral: |offset.x| > 88 o |velocity.x| > 600 → onDismiss */}
  onPointerEnter={() => onHold(true)} onPointerLeave={() => onHold(false)}
  onFocus={() => onHold(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) onHold(false); }}
  onKeyDown={(e) => { if (e.key === "Escape" && onDismiss) { e.stopPropagation(); onDismiss(); } }}
  {...bubbleMotion(reducedMotion)}>
  <div className="hm2-bubble-body">
    <button type="button" className="hm2-bubble-main" aria-haspopup="dialog"
      aria-label={`${name}: ${text}. ${action ?? t("Abrir Vita")}`} onClick={onOpen}>
      <span className="hm2-bubble-name">{name}</span>
      <span className="hm2-bubble-text">{text}</span>
      {action && <span className="hm2-bubble-action">{action}</span>}
    </button>
    {onDismiss && (
      <IonButton fill="clear" className="hm2-bubble-close" onClick={onDismiss} aria-label={t("Descartar aviso")}>
        <IonIcon slot="icon-only" icon={closeOutline} aria-hidden="true" />
      </IonButton>
    )}
  </div>
</motion.div>
```

Se conserva lo de hoy: un arrastre que termina sobre la burbuja no cuenta como toque (`dragged.current`).

#### 2.1.2 Contenido de la burbuja (prioridad)

| Prioridad | `kind` | Condición | Texto | Acción al tocar | Comportamiento |
|---|---|---|---|---|---|
| 1 | `call` | `activeCallLabel` (llamada minimizada) | `activeCallLabel` + acción "Restaurar llamada" | `openVita` | **Persistente** mientras dure la llamada. Sin ✕ y sin temporizador: es la forma de volver a la llamada. |
| 2 | `intro` | `showVoiceIntro` (1.ª visita de la sesión) | "Soy Vita, tu agente de salud con IA. ¿En qué te ayudo hoy?" + "Hablar con Vita" | `intro.startVoice` | Es la **primera aparición** de la sesión. Visible 9 s. |
| 3 | `tip` | `suggestion` con `id !== "ask"` | `t(suggestion.text, suggestion.params)` | `openVita` | Programada (tabla 2.1.3). ✕ o deslizar → `dismiss(id)` (todo el día). |
| — | — | `suggestion.id === "ask"`, `loading` o sin sugerencia | — | — | **No aparece**: "¿En qué te ayudo hoy?" no es una novedad. El compositor y la Perla ya invitan a hablar. |

#### 2.1.3 Programación (`useVitaBubbleSchedule`)

```ts
export const BUBBLE_TIMING = {
  firstDelayMs: 1200,        // tras entrar a Inicio (y tras la entrada en capas)
  visibleMs: 7000,           // tip
  introVisibleMs: 9000,      // intro
  newTipDelayMs: 800,        // cuando cambia suggestion.id
  repeatMs: 5 * 60_000,      // reaparición del mismo tip
  resumeMinMs: 2500,         // tras quitar el foco o el puntero
  maxAutoShowsPerTip: 3,     // por sesión (Map de módulo, como seenThisSession)
} as const;

export function useVitaBubbleSchedule(input: {
  contentKey: string | null;   // "call" | "intro" | `${id}:${text}` | null
  persistent: boolean;         // kind === "call"
  blocked: boolean;            // overlayOpen || screen !== "home"
  inView: boolean;             // header visible en el scroll
  visibleMs: number;
}): { visible: boolean; hold: (on: boolean) => void; hide: () => void };
```

Reglas:

1. `persistent` → `visible = true` siempre, aunque esté `blocked`. La llamada ya oculta Inicio cuando está a pantalla completa.
2. `blocked || !inView || document.hidden` → `visible = false` de inmediato y se limpian los timers. Al desbloquear, se reprograma con `max(firstDelayMs, lastShownAt + repeatMs − now)`. Si el `contentKey` nunca se mostró, se usa `firstDelayMs`.
3. Cada `contentKey` nuevo (no visto en la sesión) aparece a los `newTipDelayMs`. Un `contentKey` ya visto reaparece a los `repeatMs` como mínimo, hasta `maxAutoShowsPerTip`. Después solo vuelve en la siguiente sesión.
4. Visible durante `visibleMs`. `hold(true)` (hover o foco dentro) **pausa** el reloj (WCAG 2.2.2). `hold(false)` reanuda con `max(restante, resumeMinMs)`.
5. `hide()` (✕, deslizar, Escape) oculta y cuenta como mostrado. Para un tip, además llama a `dismiss(id)`.
6. `visibilitychange` → oculto pausa todo. Al volver aplica la regla 2.
7. Cuando la burbuja aparece con un tip **nuevo** que no es el primero de la sesión, se mantiene el rebote del orbe y el `light()` (máx. 1 por sesión, lógica actual). Con `reducedMotion`, sin rebote.
8. **Anuncio**: solo la **primera** aparición de cada `contentKey` escribe `"Vita: {text}"` en la live region `wl-sr-only`. Las repeticiones no se anuncian.
9. Si la burbuja se oculta, el contenido sigue disponible: la fila "Vita sugiere" de `HomeShortcuts` muestra la misma sugerencia, y tocar la Perla abre Vita.

#### 2.1.4 CSS (reemplaza en `home-v2.css` los bloques `.hm2-greeting*`, `.hm2-vita`, `.hm2-hero-orb`, `.hm2-cloud*`, `.hm2-cloud-dismiss`)

```css
/* ---- Header corto: saludo + Perla; la burbuja flota, no ocupa sitio ---- */
.hm2-head-row {
  --hm2-pearl-size: clamp(96px, 30cqw, 120px);
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) var(--hm2-pearl-size);
  align-items: start;
  column-gap: 4px;
  min-height: var(--hm2-pearl-size);
  margin-top: 6px;
  isolation: isolate;
  z-index: 3;                 /* la burbuja que cuelga debe pintar sobre el compositor (.vita-home-composer-inline: position relative, z-index 1) */
}
.hm2-header { position: relative; z-index: 3; }   /* el header crea el contexto que compite con el compositor; sin esto la burbuja queda debajo */
/* .hm2-inner tiene overflow visible (home-v2.css:64): no recorta la burbuja. */
.hm2-greeting {
  position: relative;
  z-index: 1;
  margin: 0;
  padding-top: 10px;
  font-size: clamp(28px, 8.6cqw, 36px);
  line-height: 1.06;
  font-weight: 720;
  letter-spacing: -0.045em;
  color: var(--aw-ink);
  overflow-wrap: anywhere;
}
/* .hm2-vita deja de existir como caja: HomeVitaCloud devuelve un fragmento <>orbe + burbuja</>.
   La entrada (opacity/scale + delay) pasa al motion.div .hm2-hero-orb; la burbuja tiene su propio motion. */
.hm2-hero-orb {
  position: relative;
  inline-size: var(--hm2-pearl-size);
  aspect-ratio: 1;
  grid-column: 2;
}
/* .hm2-pearl y .hm2-hero-orb-action: se conservan tal cual. */

/* Divulgación de IA persistente (AWA-221) */
.hm2-ai-tag {
  position: absolute;
  z-index: 2;
  inset-inline-start: 6px;
  bottom: 8px;
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--aw-iris-glow) 40%, transparent);
  background: color-mix(in srgb, var(--aw-surface) 88%, transparent);
  color: var(--aw-iris-ink);
  font: 700 10px/14px var(--ion-font-family);
  letter-spacing: 0.04em;
  pointer-events: none;
  -webkit-backdrop-filter: blur(6px);
  backdrop-filter: blur(6px);
}

/* ---- Burbuja de cómic de Vita ---- */
.hm2-bubble {
  --bubble-bg: color-mix(in srgb, var(--aw-surface) 94%, transparent);
  --bubble-line: color-mix(in srgb, var(--aw-iris-glow) 34%, transparent);
  position: absolute;
  z-index: 4;
  inset-inline-start: 0;
  top: calc(100% - 34px);                  /* cuelga bajo el saludo, a la izquierda de la Perla */
  inline-size: min(calc(100% - var(--hm2-pearl-size) * 0.35), 300px);
  transform-origin: calc(100% - 30px) 0;   /* nace de la colita, bajo la Perla */
  touch-action: pan-y;
}
.hm2-bubble-body {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: start;
  border-radius: 20px 8px 20px 20px;       /* esquina corta junto a la colita */
  border: 1px solid transparent;
  background:
    linear-gradient(var(--bubble-bg), var(--bubble-bg)) padding-box,
    linear-gradient(120deg,
      color-mix(in srgb, var(--aw-iris-glow) 55%, transparent),
      color-mix(in srgb, var(--aw-aqua) 40%, transparent) 55%,
      color-mix(in srgb, var(--aw-iris-glow) 30%, transparent)) border-box;
  box-shadow:
    0 1px 2px color-mix(in srgb, var(--aw-ink) 5%, transparent),
    0 10px 24px color-mix(in srgb, var(--aw-iris-ink) 12%, transparent);
  -webkit-backdrop-filter: blur(12px) saturate(1.15);
  backdrop-filter: blur(12px) saturate(1.15);
}
/* Colita: apunta hacia arriba, a la Perla */
.hm2-bubble-body::after {
  content: "";
  position: absolute;
  top: -7px;
  inset-inline-end: 24px;
  width: 13px;
  height: 13px;
  background: var(--bubble-bg);
  border-top: 1px solid var(--bubble-line);
  border-inline-start: 1px solid var(--bubble-line);
  border-top-left-radius: 3px;
  transform: rotate(45deg);
}
.hm2-bubble-main {
  display: grid;
  gap: 3px;
  min-width: 0;
  margin: 0;
  padding: 10px 4px 12px 14px;
  border: 0;
  border-radius: 20px;
  background: transparent;
  color: var(--aw-ink);
  font: inherit;
  text-align: start;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}
.hm2-bubble-main:focus-visible { outline: 2px solid var(--aw-iris); outline-offset: 2px; }
.hm2-bubble-name { font-size: 12px; line-height: 16px; font-weight: 650; color: var(--aw-iris-ink); }
.hm2-bubble-text {
  font-size: 14.5px;
  line-height: 1.38;
  font-weight: 500;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.hm2-bubble-action { font-size: 13px; line-height: 18px; font-weight: 650; color: var(--aw-iris-ink); }
.hm2-bubble[data-live] .hm2-bubble-text { font-size: 16px; font-weight: 700; line-height: 1.2; }
.hm2-screen ion-button.hm2-bubble-close {
  width: 36px;
  height: 36px;
  margin: 2px 2px 0 0;
  --padding-start: 0;
  --padding-end: 0;
  --border-radius: 50%;
  --color: var(--aw-muted);
  --background-activated: var(--aw-iris);
  --background-activated-opacity: 0.08;
}
.hm2-bubble-close ion-icon { font-size: 16px; }
```

Quitar: `.hm2-greeting-sub`, `.hm2-cloud*`, `.hm2-cloud-dismiss` y `.hm2-intro-voice-link` (lo sustituye `.hm2-bubble-action`). En `home-vita-presence.css` cambiar los selectores `.hm2-live-call .hm2-cloud-text` por `.hm2-bubble[data-live] .hm2-bubble-text`. El halo `html[data-vita-minimized-phase] .hm2-header::before` se conserva.

#### 2.1.5 Animación (framer-motion)

```ts
const bubbleMotion = (reduced: boolean): MotionProps => reduced
  ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.15 } }
  : {
      initial: { opacity: 0, scale: 0.6, y: -6 },
      animate: { opacity: 1, scale: 1, y: 0 },
      exit: { opacity: 0, scale: 0.88, y: -4, transition: { duration: 0.16, ease: "easeIn" } },
      transition: transition("momentum"),   // mismo spring "pop" de la nube actual
    };
```

- La burbuja nace de la colita gracias a `transform-origin`.
- Al aparecer un tip (no en la llamada ni en `reducedMotion`) se llama a `pearl.current?.greet()` para que la Perla "hable". La Perla ya tiene ese método.
- Con `prefers-reduced-motion` la **programación es la misma**. Solo cambia a fundido de 150 ms, sin escala y sin rebote del orbe.

#### 2.1.6 Accesibilidad

- `h1` = solo el saludo. El nombre accesible de la Perla incluye la divulgación: "Abrir Vita, tu agente de salud con IA".
- La burbuja no es `role="dialog"` ni roba el foco. Su botón principal es enfocable mientras está visible. Al cerrarla con ✕ o Escape, el foco vuelve al botón de la Perla (`orbButtonRef.current?.focus()`: `ion-button` no tiene `setFocus()`, pero su host delega el foco).
- Destino táctil: la burbuja mide ≥ 44 px de alto y ✕ mide 36 px dentro de un margen de 44 px.
- Hay alternativa al deslizamiento: el botón ✕ es siempre visible. Antes solo aparecía con el foco del teclado.

---

### 2.2 "Para ahora": 4 acciones cortas, siempre visibles

#### Decisión

Se **elimina** el modo compacto fijo (pinned strip) y el carrusel. "Para ahora" pasa a ser una sola superficie con 4 columnas, en el flujo, sin scroll horizontal. Cabe a 320 pt y ocupa ~96 px de alto. Al ser tan corta ya no hace falta fijarla.

**Borrar**: `HomeForTodayCompact` (y su lógica de glide, repeats y hold), `home-compact-carousel.css`, `usePinnedAbove` (se reconvierte, §2.1), `FOR_TODAY_STRIP_HEIGHT`, `forTodayRef`, `forTodayPinned`, `fixedSlotPlacement="before"` en `IonContent`, `.hm2-content::part(scroll) { scroll-padding-top: 72px }` y `<HomeForTodayCompact slot="fixed" …>`. `IonRefresher slot="fixed"` se mantiene.

**Reemplazar** `HomeForToday.tsx` por `HomeQuickActions.tsx`. Se borra el archivo viejo con sus `TILES` y el arte `home-v2/food|exercise|sleep.webp`. Esos assets se conservan si otros módulos los importan (verificar con grep antes de borrar).

#### Las 4 acciones

| # | `id` | Icono (Ionicons, sin disco) | Etiqueta ES / EN | Meta (2.ª línea) | Destino |
|---|---|---|---|---|---|
| a | `supplements` | `leafOutline` | "Registrar suplementos" / "Log supplements". **Con objetivo "Bajar de peso" verificado**: "Registrar producto" / "Log product" | "1 toma hoy" / "{count} tomas hoy" / "Sin tomas hoy" (claves existentes) | `setSupplementsOpen(true)` → `SupplementsSheet` |
| b | `symptoms` | `thermometerOutline` | "Registrar síntomas" / "Log symptoms" | — (sin meta) | `canManage` → `HomeSymptomsSheet` (nuevo). Si no, → cierre del día con foco en síntomas |
| c | `emergency` | `callOutline` | "Contacto de emergencia" / "Emergency contact" (clave existente) | Nombre de pila de `user.fam1Nombre`. Sin contacto: "Sin registrar" con `data-tone="attention"` | `HomeEmergencyContactSheet` (nuevo) |
| d | `weight` | `scaleOutline` | "Registrar peso" / "Record weight" (clave existente) | "IMC {value}" / "BMI {value}" (1 decimal, con locale). Sin IMC: "Sin registro" | `HomeWeightSheet` (nuevo, §2.2.3) |

**Condición de (a)**: `const weightProduct = verifiedGoal === GOAL_LABEL.bajar;`. `verifiedGoal` ya se calcula en `WellnessHome` con `verifiedPlanGoal()`. Solo cambia la etiqueta y el `aria-label` ("Registrar tu producto de control de peso" / "Log your weight-management product"). El destino es el mismo.

**Fallback de (a)** cuando el módulo de suplementos no está habilitado: hoy `useSupplementsToday()` devuelve `null` tanto si "no habilitado" como si "cargando". Cambia su firma a:

```ts
export function useSupplementsToday():
  | { status: "loading" }
  | { status: "off" }
  | { status: "ready"; dosesToday: number }
```

`WellnessHome` adapta `withSupplements(…)` (`status === "ready" ? { dosesToday } : null`).

- `loading`: la tile se muestra con la meta vacía y `disabled`.
- `off`: la tile se convierte en **"Registrar comida"** (`restaurantOutline`, "Registrar comida" (clave existente, EN "Register meal"), destino `openNutritionToday`). Así no se pinta un acceso que no lleva a ningún sitio y la fila sigue con 4 acciones reales.

#### 2.2.1 JSX (`HomeQuickActions.tsx`)

```tsx
export type QuickAction = {
  id: "supplements" | "symptoms" | "emergency" | "weight" | "meal";
  icon: string;
  label: string;          // clave i18n
  ariaLabel?: string;     // clave i18n (si difiere)
  meta?: string;          // ya traducido/formateado
  tone?: "attention";
  sheet?: boolean;        // abre una hoja → aria-haspopup="dialog"
  disabled?: boolean;
  onOpen: () => void;
};

export function HomeQuickActions({ actions, onSeeAll, motionProps }: {
  actions: readonly QuickAction[];   // exactamente 4
  onSeeAll: () => void;
  motionProps?: MotionProps;
}) {
  const { t } = useI18n();
  return (
    <motion.section className="hm2-section hm2-quick-section" aria-labelledby="hm2-quick-title" {...motionProps}>
      <div className="hm2-section-head">
        <h2 id="hm2-quick-title">{t("Para ahora")}</h2>
        <IonButton fill="clear" className="hm2-link-button" data-quick-all onClick={onSeeAll} aria-haspopup="dialog">
          {t("Ver todo")}
        </IonButton>
      </div>
      <ul className="hm2-quick">
        {actions.map((action) => {
          const label = t(action.label);
          return (
            <li key={action.id}>
              <IonButton fill="clear" className="hm2-quick-action" data-quick={action.id}
                disabled={action.disabled}
                aria-haspopup={action.sheet ? "dialog" : undefined}
                aria-label={action.meta ? `${t(action.ariaLabel ?? action.label)}. ${action.meta}` : t(action.ariaLabel ?? action.label)}
                onClick={action.onOpen}>
                <span className="hm2-quick-stack">
                  <IonIcon icon={action.icon} className="hm2-quick-icon" aria-hidden="true" />
                  <span className="hm2-quick-label">{label}</span>
                  <span className="hm2-quick-meta" data-tone={action.tone}>{action.meta ?? " "}</span>
                </span>
              </IonButton>
            </li>
          );
        })}
      </ul>
    </motion.section>
  );
}
```

`WellnessHome` arma `actions` con `useMemo`. Los handlers abren las hojas con el mismo patrón que hoy usa `afterClosingShortcuts` (nada que cerrar antes).

#### 2.2.2 CSS (nuevo bloque en `home-v2.css`; borrar `.hm2-for-today*` y `.hm2-tile*`)

```css
/* ---- Para ahora: 4 acciones en una superficie, iconos sueltos (sin disco) ---- */
.hm2-quick {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 2px;
  margin: 0;
  padding: 4px;
  list-style: none;
  border-radius: 22px;
  background: var(--hm2-card-fill);
  box-shadow:
    0 0 0 1px color-mix(in srgb, var(--aw-line) 60%, transparent),
    0 2px 10px color-mix(in srgb, var(--aw-iris-ink) 5%, transparent);
}
.hm2-quick > li { min-width: 0; }
.hm2-screen ion-button.hm2-quick-action {
  width: 100%;
  height: auto;
  min-height: 88px;
  margin: 0;
  --padding-start: 4px;
  --padding-end: 4px;
  --padding-top: 10px;
  --padding-bottom: 8px;
  --border-radius: 18px;
  --background: transparent;
  --background-hover: var(--aw-iris-soft);
  --background-hover-opacity: 0.5;
  --background-activated: var(--aw-iris);
  --background-activated-opacity: 0.08;
  --color: var(--aw-ink);
  letter-spacing: 0;
  text-transform: none;
  font: inherit;
}
.hm2-screen ion-button.hm2-quick-action:focus-visible { outline: 2px solid var(--aw-iris); outline-offset: -2px; border-radius: 18px; }
.hm2-quick-stack {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  width: 100%;
  min-width: 0;
}
.hm2-quick-icon {
  font-size: 26px;
  color: var(--aw-iris-ink);
  --ionicon-stroke-width: 28px;
}
.hm2-quick-label {
  max-width: 100%;
  font: 600 clamp(11px, 3.4cqw, 12px)/1.2 var(--ion-font-family);
  text-align: center;
  white-space: normal;
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  min-height: 2.4em;          /* alinea las 4 metas aunque una etiqueta sea de 1 línea */
}
.hm2-quick-meta {
  max-width: 100%;
  font: 500 11px/1.25 var(--ion-font-family);
  color: var(--aw-muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.hm2-quick-meta[data-tone="attention"] { color: var(--aw-iris-ink); font-weight: 650; }
```

#### 2.2.3 Hojas nuevas

Las tres son `IonModal` de tipo sheet: `breakpoints={[0, 1]}`, `initialBreakpoint={1}`, `handle`, `aria-labelledby`, botón Cerrar (`close`, `aria-label={t("Cerrar")}`). Se montan al final de `WellnessHome`, junto a `SupplementsSheet`. Usan la clase base `hm2-sheet` (fondo `--aw-canvas`, padding `0 var(--hm2-gutter) calc(24px + var(--ion-safe-area-bottom))`, título 20px/700 `--aw-ink`). Copian la estructura de `HomeRemaining` (`.hm2-remaining-panel`/`header`) para no inventar otro patrón.

**(b) `home/HomeSymptomsSheet.tsx`**

- Exportar el `EffectForm` interno de `components/medications/PatientMedicationEffects.tsx` como `SymptomReportForm` sin cambiar su lógica. `PatientMedicationEffects` sigue usándolo.
- Agregar una prop opcional `presets?: readonly string[]`. Pinta una fila de `IonChip` encima del input "Síntoma", y tocar un chip escribe su texto traducido en el input.
- Presets: `["Mareo", "Fatiga", "Náuseas", "Dolor de cabeza", "Hambre", "Insomnio"]`. Las claves de `SYMPTOMS` ya existen, más "Dolor de cabeza".
- Props de la hoja: `owner` (`sessionUserId(getAccessToken())`, igual que `MedicationsPage`) y `treatments` (`useDailyMedications().data?.treatments ?? []`, activos).
- `onSaved` → invalidar `["medications","effects",owner]`, cerrar y mostrar el toast "Reporte guardado" (clave existente).
- Título: "Registrar síntomas". Subtítulo: "Tu equipo de salud verá este reporte." / "Your care team will see this report."
- Debajo, el aviso fijo: "Si es una urgencia, usa SOS." con un `IonButton fill="clear"` "Abrir SOS" que llama a `onPanic`. Es el mismo patrón que `SupplementsSheet.onPanic`.
- **Gating**: `useMedicationCapabilities().canManage`. Si es `false`, la tile no abre la hoja: hace `setCloseDayFocus("symptoms"); navigate("wellness-checkin")` (§2.2.4).

**(c) `home/HomeEmergencyContactSheet.tsx`**

```tsx
<IonModal className="hm2-sheet hm2-emergency-sheet" isOpen={open} breakpoints={[0, 1]} initialBreakpoint={1} handle
  aria-labelledby="hm2-emergency-title" onDidDismiss={onDidDismiss}>
  <IonContent className="hm2-sheet-content">
    <div className="hm2-remaining-panel">
      <IonButton fill="clear" className="hm2-remaining-close" onClick={onClose} aria-label={t("Cerrar")}>…</IonButton>
      <p className="hm2-sheet-note">{t("Esta persona recibe tu alerta SOS por llamada, SMS y correo.")}</p>
      <EmergencyContactSection prefix="hm2-emg" headingId="hm2-emergency-title" onSaved={onClose} />
    </div>
  </IonContent>
</IonModal>
```

`EmergencyContactSection` ya muestra "Contacto de emergencia actualizado". No se agrega otro toast.

**(d) `home/HomeWeightSheet.tsx` + `home/useHomeBodyWeight.ts`**

Datos (`useHomeBodyWeight(motor, planOwner)`), todos reales:

```ts
type WeightPoint = { date: string; kg: number; source: "close-day" | "clinical" };
export function useHomeBodyWeight(motor: MotorDayView /* de home-today.ts */, account: string | null): {
  status: "loading" | "ready";
  latest: WeightPoint | null;
  previous: WeightPoint | null;        // punto anterior con fecha distinta
  trend: WeightPoint[];                // últimos ≤ 8, ASC
  heightM: number | null;              // history.heightCm / 100
  bmi: number | null;                  // computeBmi(latest.kg, heightM)
  category: "under" | "reference" | "over" | "obesity" | null;
  canRecordToday: boolean;             // hoy aún no se cerró el día
}
```

- **Fuentes**, unidas por fecha. Si dos coinciden en el mismo día, gana `close-day`:
  1. `motor.day.sync?.logs` con `weightKg != null`, que son los cierres del Motor. **Solo llega si el paciente dio el consentimiento `sensitive-data`**: `readMotorDay` añade `includeSync=true&historyDays=28` solo en ese caso (`motor-plan-api.ts:161`). Sin consentimiento, esta fuente queda vacía y no se pide nada extra;
  2. `checkinHistory(motorCheckinOwner(account, personId))` con `weightKg` (cierres locales pendientes de sync);
  3. `useMyMetricsHistory(["weight"])` → serie `weight`, la clínica registrada por el equipo.
- `heightCm` sale de `useMyMetricsHistory(["weight"]).history?.heightCm`.
- Categorías OMS: `< 18.5` "Bajo peso", `18.5–24.9` "Rango de referencia" (clave existente), `25–29.9` "Sobrepeso", `≥ 30` "Obesidad" (claves existentes salvo "Bajo peso").
- `canRecordToday`: replica exactamente el cálculo de `WellnessCloseDay.tsx:104-120`:

  ```ts
  const remote = motor.kind === "ready" ? motor.day : undefined;
  const account = motorPlanUserId();
  const scope = account && remote?.personId ? motorCheckinOwner(account, remote.personId)
    : motor.kind === "legacy" ? checkinOwner(user) : undefined;
  const key = checkinKey(remote?.todayLocalDate ?? localISODate(new Date()), remote?.today);
  const closed = (remote?.logStatus === "recorded") || Boolean(scope && loadCheckins(scope)[key]);
  const canRecordToday = Boolean(scope) && !closed && !(motor.kind === "ready" && remote?.status.state === "paused");
  ```

  La misma `scope` se usa para leer `checkinHistory(scope)` (fuente 2). Extrae el cálculo de `scope`/`key` a una función compartida en `checkin-store.ts` (`closeDayScope(motor, user)`) y úsala en los dos sitios para que no diverjan.

Wireframe de la hoja:

```
┌──────────── ▬ ────────────────────────┐
│ Peso e IMC                          ✕ │
│ ╭───────────────────────────────────╮ │
│ │ 82,4 kg               IMC 27,4    │ │  peso 28px/700 · IMC 20px/700 iris-ink
│ │ ↓ 0,6 kg desde el 3 dic           │ │  delta neutro (sin rojo/verde)
│ │  ╱╲__╱‾‾╲__•                       │ │  sparkline SVG (≤ 8 puntos)
│ │ ▁▁▁[██ referencia ██]▁▁▁▁●▁▁▁▁▁▁  │ │  escala 15–35 + banda 18,5–24,9 + pin
│ │ 15    18,5      24,9           35 │ │
│ │ [ Sobrepeso · OMS ]               │ │  chip neutro (iris-soft)
│ ╰───────────────────────────────────╯ │
│ Talla 1,74 m · Último registro 9 dic │  13px muted
│ [      Registrar peso de hoy       ] │  primario (gradiente)
│ El IMC es una referencia general y no│  12px muted
│ distingue músculo de grasa. Consulta │
│ a tu equipo de salud.                │
└───────────────────────────────────────┘
```

- **Escala**: extraer de `BodyProfilePage` la escala del IMC (constantes `BMI_REF_LO/HI`, `BMI_SCALE_MIN/MAX` y el marcado `bp-bmi-scale`) a `src/components/body/BmiScale.tsx`, y usarla en las dos pantallas. Sus estilos ya están en `global.css` (`bp-bmi-*`).
- **Sparkline** (gráfico bespoke, excepción permitida):

```tsx
<svg className="hm2-weight-spark" viewBox="0 0 120 36" preserveAspectRatio="none" aria-hidden="true">
  <path d={area} fill="color-mix(in srgb, var(--aw-iris-soft) 70%, transparent)" />
  <path d={line} fill="none" stroke="var(--aw-iris)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
  <circle cx={lastX} cy={lastY} r="3" fill="var(--aw-iris-ink)" />
</svg>
```

  Va acompañado de un texto para lector de pantalla (`wl-sr-only`): "Tendencia de {count} registros: de {first} a {last} kg." Con menos de 2 puntos no se pinta la sparkline.
- **Delta**: `arrowDownOutline`, `arrowUpOutline` o `removeOutline`, en color `--aw-muted`. **Sin juicio clínico** (misma regla que `WeightEvolutionSection`).
- **CTA** (en este orden de decisión):
  1. `useCanRecordWeight(weightOpen, planOwner)` (Admin). Solo consulta `/me` con la hoja abierta, no en cada montaje de Inicio → "Registrar peso" → `WeightRecordModal` (flujo Admin existente). Al guardar se invalida `measurementsKeys.myMetricsHistory`.
  2. `canRecordToday` → "Registrar peso de hoy" → `setCloseDayFocus("weight"); navigate("wellness-checkin")`.
  3. Si no → botón `disabled` y la nota "Ya cerraste el día de hoy. Podrás registrar tu peso en tu próximo cierre."
- **Vacíos**:
  - Sin peso: "Aún no hay registros de peso." Se oculta la tarjeta y queda la CTA.
  - Con peso y sin talla: se muestra el peso y "Falta tu talla para calcular el IMC. Tu equipo de salud puede registrarla."
  - `status === "loading"`: `IonSkeletonText` de 2 líneas dentro de la tarjeta.
- **Meta de la tile (d)**: `bmi != null` → "IMC 27,4". Si no hay IMC pero hay peso → "82,4 kg". Si no hay nada → "Sin registro".

CSS de la tarjeta de la hoja:

```css
.hm2-weight-card {
  display: grid;
  gap: 10px;
  padding: 16px;
  border-radius: 22px;
  background: linear-gradient(170deg, var(--aw-surface) 0%, color-mix(in srgb, var(--aw-iris-soft) 45%, var(--aw-surface)) 100%);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--aw-iris-glow) 16%, transparent);
}
.hm2-weight-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
.hm2-weight-kg { font-size: 28px; line-height: 1.1; font-weight: 700; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; color: var(--aw-ink); }
.hm2-weight-bmi { font-size: 20px; font-weight: 700; color: var(--aw-iris-ink); font-variant-numeric: tabular-nums; }
.hm2-weight-delta { display: inline-flex; align-items: center; gap: 4px; font-size: 13px; color: var(--aw-muted); }
.hm2-weight-spark { width: 100%; height: 36px; display: block; }
.hm2-weight-cat { justify-self: start; --background: var(--aw-iris-soft); --color: var(--aw-iris-ink); font-weight: 600; }
.hm2-sheet-note { margin: 0; font-size: 12.5px; line-height: 1.45; color: var(--aw-muted); }
```

#### 2.2.4 Hint para abrir el cierre del día enfocado (nuevo)

Archivo `src/features/wellness/checkin/close-day-focus.ts`. Sigue el mismo patrón que `nutrition/nutrition-tab.ts`.

```ts
const KEY = "wellness.close-day-focus.v1";
export type CloseDayFocus = "symptoms" | "weight";
export function setCloseDayFocus(focus: CloseDayFocus) { try { sessionStorage.setItem(KEY, focus); } catch { /* sin almacenamiento */ } }
export function takeCloseDayFocus(): CloseDayFocus | null {
  try { const v = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY); return v === "symptoms" || v === "weight" ? v : null; }
  catch { return null; }
}
```

En `WellnessCloseDay.tsx` se lee una vez al montar. Con el día **no** guardado:
- `"weight"` → `setSheetOpen(true)` (la hoja de medidas que ya existe);
- `"symptoms"` → `scrollIntoView({ block: "center" })` y `focus()` sobre el encabezado del grupo de síntomas (`tabIndex={-1}`).

Con el día ya guardado no hace nada.

---

### 2.3 "Tu plan de bienestar" más suave, Agua/Kcal fuera y nuevo icono para "Hoy te queda"

#### Archivos

| Archivo | Acción |
|---|---|
| `home/HomeTodayCard.tsx` | Quitar el bloque `hm2-hero-metrics`. Nueva prop `trailing?: ReactNode`, que se pinta al final de `.hm2-hero-chips` y en la esquina de los estados loading y unavailable. Nueva prop `onOpenMetrics`. Exportar `HomeDayMetrics` (reutiliza `DayBar`). |
| `home/HomeRemaining.tsx` | Exportar `HomeRemainingTrigger`. En la cabecera de la hoja, `bagArt` → icono `checkboxOutline` en un cuadro lavanda (`.hm2-remaining-icon`). |
| `home/HomeShortcuts.tsx` | La tile "Hoy te queda" deja de usar `bagArt`: `<span className="hm2-shortcuts-art hm2-shortcuts-art-icon"><IonIcon icon={checkboxOutline} /></span>`. |
| `home/WellnessHome.tsx` | Quitar `<IonButton className="hm2-bag-trigger">` y el import de `bagArt`. Pasar `trailing={<HomeRemainingTrigger …/>}` a `HomeTodayCard`. En onboarding, ponerlo en la cabecera de `.hm2-onboarding`. |
| `home/home-plan-hero.css` / `home-v2.css` | Valores nuevos (abajo). Borrar `.hm2-bag-trigger*`, `.hm2-plan-region :is(…) { padding-inline-end: 52px }` y `.hm2-plan-region:has(.hm2-hero) .hm2-bag-trigger`. |

`capabilities.ts` (el `goal` con `bagArt`) **no se toca**: ese arte sigue siendo el de "Metas".

#### 2.3.1 Icono de "Hoy te queda"

- Qué representa: la lista de **acciones pendientes del protocolo de hoy**, con "Empezar por…". Es una lista de tareas. No es un regalo ni un cofre: "Cofre" ya usa `giftOutline` y significa recompensa.
- Icono: **`checkboxOutline`** (Ionicons, verificado en `node_modules/ionicons/icons`), 24 px, color `--aw-iris-ink`, **sin disco**.
- Badge: `IonBadge` con el número de pendientes (`pendingCount > 0`). Mide 18 px como mínimo, fondo `--aw-iris`, texto `--aw-surface` 10,5px/700, y un aro de 2px del color de la tarjeta para que se separe del icono. Lleva `aria-hidden` (como hoy).

```tsx
export function HomeRemainingTrigger({ count, expanded, onOpen }: { count: number; expanded: boolean; onOpen: () => void }) {
  const { t, lang } = useI18n();
  const n = new Intl.NumberFormat(lang === "en" ? "en-US" : "es-CO");
  return (
    <IonButton fill="clear" className="hm2-remaining-trigger" onClick={onOpen}
      aria-label={t("Hoy te queda")} aria-haspopup="dialog" aria-expanded={expanded}>
      <IonIcon slot="icon-only" icon={checkboxOutline} aria-hidden="true" />
      {count > 0 && <IonBadge aria-hidden="true">{n.format(count)}</IonBadge>}
    </IonButton>
  );
}
```

```css
.hm2-screen ion-button.hm2-remaining-trigger {
  position: relative;
  flex: none;
  width: 40px;
  height: 40px;
  margin: -4px -6px -4px auto;   /* empuja a la derecha de la fila de chips */
  --padding-start: 0;
  --padding-end: 0;
  --border-radius: 12px;
  --background: transparent;
  --background-activated: var(--aw-iris);
  --background-activated-opacity: 0.08;
  --color: var(--aw-iris-ink);
}
.hm2-remaining-trigger ion-icon { font-size: 24px; }
.hm2-remaining-trigger ion-badge {
  position: absolute;
  top: 1px;
  inset-inline-end: 0;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  --background: var(--aw-iris);
  --color: var(--aw-surface);
  border-radius: 999px;
  box-shadow: 0 0 0 2px var(--aw-surface-2);
  font: 700 10.5px/18px var(--ion-font-family);
}
.hm2-remaining-icon {
  display: grid; place-items: center;
  width: 48px; height: 48px; border-radius: 14px;
  background: var(--aw-iris-soft); color: var(--aw-iris-ink);
}
.hm2-remaining-icon ion-icon { font-size: 26px; }
.hm2-shortcuts-art-icon { display: grid; place-items: center; width: 52px; height: 52px; color: var(--aw-iris-ink); }
.hm2-shortcuts-art-icon ion-icon { font-size: 30px; }
```

`.hm2-hero-chips`: quitar `padding-inline-end: 46px` (el trigger ya va dentro de la fila).

#### 2.3.2 Tarjeta más suave (sustituye valores en `home-plan-hero.css`)

```css
.hm2-screen .hm2-hero {
  --hm2-hero-ink: var(--aw-deep);
  --hm2-hero-accent: var(--aw-iris-ink);
  --hm2-hero-chip: color-mix(in srgb, var(--aw-surface) 70%, transparent);
  --hm2-hero-glow: color-mix(in srgb, var(--aw-iris-glow) 16%, transparent);
  --hm2-hero-shadow: 0 1px 2px color-mix(in srgb, var(--aw-ink) 3%, transparent),
    0 8px 20px color-mix(in srgb, var(--aw-iris-ink) 6%, transparent);
  margin-top: 16px;
  padding: 14px 16px 16px;
  border-radius: 24px;
  border: 1px solid color-mix(in srgb, var(--aw-iris-glow) 16%, transparent);
  background:
    radial-gradient(110% 80% at 100% 0%, color-mix(in srgb, var(--aw-iris-glow) 14%, transparent), transparent 60%),
    linear-gradient(170deg, var(--aw-surface) 0%, color-mix(in srgb, var(--aw-iris-soft) 60%, var(--aw-surface)) 100%);
  box-shadow: var(--hm2-hero-shadow);
}
.hm2-hero-chips { padding-inline-end: 0; min-height: 32px; }
.hm2-screen ion-badge.hm2-hero-chip { min-height: 28px; font-size: 12.5px; --padding-start: 10px; --padding-end: 10px; }
.hm2-screen ion-badge.hm2-hero-day { box-shadow: none; }
.hm2-hero-main { margin-top: 14px; }
.hm2-hero-title { font-size: clamp(20px, 6.2cqw, 24px); line-height: 1.15; }
.hm2-hero-source { margin-top: 4px; font-size: 12.5px; }
.hm2-screen .hm2-hero-ring {
  width: 84px; height: 84px;
  background: color-mix(in srgb, var(--aw-surface) 80%, transparent);
  box-shadow: none;
}
.hm2-hero-ring .hm2-plan-step-count { font-size: 20px; }
.hm2-hero-ring-caption { font-size: 9.5px; max-width: 64px; }
/* Pasos: conservan el estado (hecho/siguiente/pendiente) con menos peso */
.hm2-hero .hm2-protocol { margin-top: 14px; }
.hm2-hero .hm2-protocol-dot {
  inline-size: 40px; block-size: 40px;
  background: color-mix(in srgb, var(--aw-surface) 78%, transparent);
  box-shadow: none;
}
.hm2-hero .hm2-protocol-dot ion-icon { font-size: 20px; }
.hm2-hero [data-state="next"] > .hm2-protocol-step .hm2-protocol-dot {
  background: var(--aw-surface);
  box-shadow: 0 0 0 1.5px var(--aw-iris);
}
/* done: se conserva fondo var(--aw-iris) + check blanco */
.hm2-screen ion-button.hm2-hero-cta {
  height: 48px;
  margin-top: 14px;
  --box-shadow: 0 6px 14px color-mix(in srgb, var(--aw-iris-ink) 18%, transparent);
  font-size: 15.5px;
}
```

El skeleton de loading (`.hm2-hero-skeleton-ring`) baja a 84px.

#### 2.3.3 Agua y Kcal: nueva tira "Hoy en números" bajo la tarjeta

**Ubicación**: entre la tarjeta del plan y "Tu Progreso", dentro del fragmento que devuelve `HomeTodayCard`. Solo se pinta si `today.water || today.kcal`.

**Por qué**: Agua y Kcal son registros de **Nutrición**, no pasos del protocolo. Sacarlos aligera la tarjeta. Junto a ella siguen dando el pulso del día de un vistazo, y la tira entera lleva a **Nutrición ▸ Hoy**, donde se registran. Así se recupera además la entrada de Hidratación que desaparece de "Para ahora".

```tsx
export function HomeDayMetrics({ water, kcal, waterText, kcalText, onOpen }: {…}) {
  const { t } = useI18n();
  return (
    <IonButton fill="clear" className="hm2-day-metrics" onClick={onOpen}
      aria-label={`${t("Agua")}: ${waterText}. ${t("Kcal")}: ${kcalText}. ${t("Abrir Nutrición de hoy")}`}>
      <span className="hm2-day-metrics-grid" aria-hidden="true">
        <DayBar icon={waterOutline} label={t("Agua")} value={waterText} progress={water} tone="water" />
        <DayBar icon={flameOutline} label={t("Kcal")} value={kcalText} progress={kcal} tone="kcal" />
      </span>
      <IonIcon className="hm2-day-metrics-chevron" icon={chevronForward} aria-hidden="true" />
    </IonButton>
  );
}
```

`DayBar` recibe `icon` (18 px, sin disco: agua `--hm2-water`, kcal `--aw-iris`) junto a la etiqueta. Las fórmulas de `water` y `kcal` (con "—" si el valor es desconocido) y la animación de 600 ms con reduced motion **se mueven tal cual**.

```css
.hm2-screen ion-button.hm2-day-metrics {
  display: block;
  width: 100%;
  height: auto;
  margin: 10px 0 0;
  --padding-start: 14px;
  --padding-end: 10px;
  --padding-top: 10px;
  --padding-bottom: 10px;
  --border-radius: 18px;
  --background: var(--hm2-card-fill);
  --background-activated: var(--aw-iris);
  --background-activated-opacity: 0.06;
  --box-shadow: 0 0 0 1px color-mix(in srgb, var(--aw-line) 60%, transparent);
  --color: var(--aw-ink);
  text-transform: none;
  letter-spacing: 0;
}
.hm2-day-metrics-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; width: calc(100% - 22px); text-align: start; }
.hm2-day-metrics .hm2-metric-label { display: inline-flex; align-items: center; gap: 4px; }
.hm2-day-metrics .hm2-metric-label ion-icon { font-size: 16px; }
.hm2-metric-water .hm2-metric-label ion-icon { color: var(--hm2-water); }
.hm2-metric-kcal .hm2-metric-label ion-icon { color: var(--aw-iris); }
.hm2-day-metrics-chevron { position: absolute; inset-inline-end: 10px; top: 50%; translate: 0 -50%; font-size: 16px; color: var(--aw-muted); }
```

Borrar `.hm2-hero .hm2-hero-metrics`.

---

### 2.4 Comunidad al final

- `WellnessHome.tsx`: `HomeExploreRail` va **antes** de `HomeCommunitySection` (ver §1). El resto de props no cambia: el rail sigue filtrando `community` cuando hay `planOwner`, y Comunidad se pinta solo con `planOwner`.
- CSS: Comunidad ahora sigue al rail, así que necesita el mismo aire que hoy tiene `.hm2-section-discovery`. Añadir `.hm2-screen .hm2-community { margin-top: 28px; }` y quitar cualquier `margin-bottom` extra del rail si hace falta. El fondo de pantalla conserva el padding inferior actual (safe area).
- Movimiento: Explora `card(4 + index)`, Comunidad `card(9)` (topado).

---

## 3. Copy i18n (`src/i18n/es.json` identidad, `en.json` traducción)

Claves **nuevas**. `es.json` es un mapa identidad: `"X": "X"`.

| Clave (ES) | EN |
|---|---|
| `IA` | `AI` |
| `Abrir Vita, tu agente de salud con IA` | `Open Vita, your AI health agent` |
| `Registrar suplementos` | `Log supplements` |
| `Registrar producto` | `Log product` |
| `Registrar tu producto de control de peso` | `Log your weight-management product` |
| `Registrar síntomas` | `Log symptoms` |
| `Sin registrar` | `Not set` |
| `Sin registro` | `No record` |
| `IMC {value}` | `BMI {value}` |
| `Peso e IMC` | `Weight and BMI` |
| `{delta} kg desde el {date}` | `{delta} kg since {date}` |
| `Sin cambios desde el {date}` | `No change since {date}` |
| `Tendencia de {count} registros: de {first} a {last} kg.` | `Trend of {count} records: from {first} to {last} kg.` |
| `Bajo peso` | `Underweight` |
| `{category} · OMS` | `{category} · WHO` |
| `Talla {value} m` | `Height {value} m` |
| `Último registro {date}` | `Last record {date}` |
| `Registrar peso de hoy` | `Record today's weight` |
| `Ya cerraste el día de hoy. Podrás registrar tu peso en tu próximo cierre.` | `You've already closed today. You can record your weight at your next check-in.` |
| `Aún no hay registros de peso.` | `No weight records yet.` |
| `Falta tu talla para calcular el IMC. Tu equipo de salud puede registrarla.` | `Your height is missing, so BMI can't be calculated. Your care team can record it.` |
| `El IMC es una referencia general y no distingue músculo de grasa. Consulta a tu equipo de salud.` | `BMI is a general reference and doesn't tell muscle from fat. Check with your care team.` |
| `Tu equipo de salud verá este reporte.` | `Your care team will see this report.` |
| `Si es una urgencia, usa SOS.` | `If it's an emergency, use SOS.` |
| `Abrir SOS` | `Open SOS` |
| `Dolor de cabeza` | `Headache` |
| `Esta persona recibe tu alerta SOS por llamada, SMS y correo.` | `This person receives your SOS alert by call, text and email.` |
| `Abrir Nutrición de hoy` | `Open today's Nutrition` |
| `Vita: {text}` | `Vita: {text}` |

**Reutilizadas (ya existen):** "Registrar comida", "{value} kg", "Para ahora", "Ver todo", "Hoy te queda", "Abrir Vita", "Descartar aviso", "Hablar con Vita", "Restaurar llamada", "Vita", "Agua", "Kcal", "Registrar peso", "Reportar síntoma", "Reporte guardado", "Síntoma", "Intensidad", "Contacto de emergencia", "1 toma hoy", "{count} tomas hoy", "Sin tomas hoy", "Suplementos", "IMC", "Sobrepeso", "Obesidad", "Rango de referencia", "Mareo", "Fatiga", "Hambre", "Insomnio", "Náuseas", "Cerrar".

**Claves que quedan huérfanas** y deben borrarse si `npm run i18n:check` lo indica: "Vita, tu agente de salud con IA" (solo si ya no la usa ningún otro sitio; grep antes), "Atajos directos", "Sesión de hoy", "Hidratación" (todavía la usa `HomeShortcuts`: **no borrar**), "Dormir mejor" (la usa `capabilities.ts`: **no borrar**).

Reglas: todo texto visible pasa por `t()`. Los números y fechas se formatean con `Intl` (`es-CO` / `en-US`), nunca dentro de `t()`. Ejecutar `npm run i18n:check`.

---

## 4. Flujos: reutilizar vs crear

| Necesidad | Reutilizar | Crear (mínimo viable) |
|---|---|---|
| Registrar suplementos / producto | `SupplementsSheet`, `SupplementRegisterSheet`, `useSupplementsToday` (cambio de firma con `status`) | — |
| Registrar síntomas | `EffectForm` → exportado como `SymptomReportForm` (+ `presets`), `reportMyEffect`, `useMedicationCapabilities`, `useDailyMedications` | `HomeSymptomsSheet.tsx` (envoltura `IonModal`) |
| Fallback de síntomas | `WellnessCloseDay` (chips `SYMPTOMS`) | `close-day-focus.ts` (hint) + lectura al montar en `WellnessCloseDay` |
| Contacto de emergencia | `EmergencyContactSection` (`headingId`, `onSaved`), `EmergencyContactsForm` | `HomeEmergencyContactSheet.tsx` (envoltura) |
| Peso (paciente) | Hoja de medidas de `WellnessCloseDay` (`weightKg`) | Hint `"weight"` (mismo `close-day-focus.ts`) |
| Peso (Admin) | `WeightRecordModal`, `useCanRecordWeight` | — |
| IMC | `computeBmi`, `useMyMetricsHistory`, `motor.day.sync.logs`, `checkinHistory`, escala `bp-bmi-*` | `useHomeBodyWeight.ts`, `HomeWeightSheet.tsx`, `components/body/BmiScale.tsx` (extraída de `BodyProfilePage`) |
| Burbuja de Vita | `HomeVitaCloud` (Perla, press/greet, llamada, rebote), `useHomeVitaIntro`, `vita-cloud-store`, `pickVitaSuggestion` | `HomeVitaBubble.tsx`, `useVitaBubbleSchedule.ts`, `useInScrollView.ts` (reconversión de `usePinnedAbove`) |
| Agua/Kcal | `DayBar`, fórmulas de `HomeTodayCard`, `openNutritionToday` | `HomeDayMetrics` (export en `HomeTodayCard.tsx`) |
| "Hoy te queda" | `HomeRemaining` | `HomeRemainingTrigger` (export en `HomeRemaining.tsx`) |

**Gaps de backend (fuera de este cambio; registrar en el plan de integración):**

1. **Registro de peso self-service del paciente.** Hoy no se puede registrar peso fuera del cierre del día (una vez al día y sin editar). Propuesta: `POST /api/v1/me/weight` con `[Authorize]` y la convención `me/*`, que escriba `clinical_measurements` (`weight`), **o** proyectar `Motor365DailyLog.WeightKg` a la serie `weight` de `metrics-history`. Con cualquiera de las dos, la CTA de §2.2.3 pasa a abrir `WeightRecordModal` para todos y el IMC se calcula con una sola fuente. Hoy `ProgramController.cs:1176` lo prohíbe de forma intencional: lo tiene que decidir el owner.
2. **Talla del paciente.** El IMC necesita `heightCm`. Si falta, solo el equipo de salud puede registrarla. No hay flujo de paciente y este cambio no lo crea.

---

## 5. Tests a actualizar o crear

| Archivo | Cambio esperado |
|---|---|
| `src/features/wellness/__tests__/home-v3-header.test.tsx` | Las líneas 182 y 200 ya no encuentran "Vita, tu agente de salud con IA" visible. Sustituir por `getByRole("button", { name: "Abrir Vita, tu agente de salud con IA" })` y `getByText("IA")`. La intro ("Soy Vita, tu agente de salud con IA…") aparece tras `vi.advanceTimersByTime(1200)`: usar timers falsos. Mantener el `describe` (divulgación AWA-221). |
| `src/features/wellness/home/__tests__/home-vita-pearl.test.tsx` | Quitar las expectativas del skeleton de la nube. La burbuja se monta o desmonta según el schedule. El rebote solo ocurre en el 2.º tip nuevo. |
| `src/features/wellness/home/__tests__/useVitaBubbleSchedule.test.ts` | **Nuevo.** Con timers falsos: aparece a 1200 ms; se oculta a 7000 ms; `hold(true)` pausa y `hold(false)` reanuda con un mínimo de 2500 ms; `blocked` oculta al instante; `persistent` ignora `blocked`; reaparece a los 5 min; tope de 3 apariciones por tip; un tip nuevo aparece a 800 ms; `ask` nunca aparece; `document.hidden` pausa. |
| `src/features/wellness/home/__tests__/home-for-today-carousel.test.tsx` | **Borrar** (el carrusel desaparece). |
| `src/features/wellness/__tests__/home-shortcuts-community.test.tsx` | Borrar el `describe("Para ahora fijo y encogido en Inicio (AWA-215)")` (líneas ~130–250: IntersectionObserver, `strip()`, `[data-for-today-compact]`). Conservar lo de Comunidad. |
| `src/features/wellness/home/__tests__/home-quick-actions.test.tsx` | **Nuevo.** Hay exactamente 4 `[data-quick]`. Con objetivo "Bajar de peso" verificado, (a) dice "Registrar producto". Con suplementos `off`, (a) es "Registrar comida". (c) dice "Sin registrar" si no hay `fam1Nombre`. (d) muestra "IMC 27,4" con `heightCm` = 174 y peso 83. (b) sin `canManage` llama a `navigate("wellness-checkin")` y deja el hint `"symptoms"`. No hay `.hm2-carousel` ni `role=navigation` "Atajos directos". |
| `src/features/wellness/__tests__/wellness-home.test.tsx` | Líneas 453–454: `quick` pasa a ser `region "Para ahora"` / `.hm2-quick`, y el orden composer → quick → plan se mantiene. **Añadir** plan → `#hm2-explore-title` → `#hm2-community-title` con `compareDocumentPosition`. Las pruebas de "Hoy te queda" (476–493) siguen valiendo por `getByLabelText("Hoy te queda")`. |
| `src/features/wellness/home/__tests__/home-plan-hero.test.tsx` | Las expectativas de Agua/Kcal dentro de `.hm2-hero` pasan a `HomeDayMetrics`: botón con nombre "Agua: … Kcal: … Abrir Nutrición de hoy". Hay que comprobar que `.hm2-hero` **no** contiene "Agua", y que el `trailing` se pinta en la fila de chips. |
| `src/features/wellness/__tests__/supplements-sheet.test.tsx` / `useSupplementsToday` | Ajustar a la nueva firma `{ status }`. |
| `src/features/wellness/__tests__/wellness-close-day.test.tsx` | **Añadir**: `takeCloseDayFocus("weight")` abre la hoja de medidas, y no hace nada si el día ya está guardado. |
| `src/features/wellness/home/__tests__/useHomeBodyWeight.test.ts` | **Nuevo.** Une las fuentes por fecha (gana close-day), calcula el delta contra la fecha anterior, las categorías OMS en los límites 18,5/25/30 y `canRecordToday` con `logStatus: "recorded"`. |
| `src/pages/__tests__/BodyProfilePage*` (si existe) | Que siga pasando tras extraer `BmiScale`. |
| `e2e/awa-214-221-home-v3.mjs:175` | Sustituir el texto del subtítulo por el botón "Abrir Vita, tu agente de salud con IA" / "Open Vita, your AI health agent" y el tag "IA"/"AI". |
| `e2e/kan173-matrix.spec.mjs:90–108` | La prueba de escala de "Para ahora" ya no espera scroll horizontal (`content > width`). Nueva aserción: 4 elementos, `scrollWidth <= clientWidth` y alto de la lista ≤ 104 px a 320 pt. Textos: "Registrar suplementos" (o "Registrar comida" en el fixture sin módulo), "Registrar síntomas", "Contacto de emergencia", "Registrar peso". |
| `e2e/awa199-ios-polish.spec.mjs` | Revisar la referencia a Explora ("Ver todo"). El botón ahora es `[data-quick-all]`. |
| Snapshots visuales (`pase2-visual.spec.mjs`, `diomedes-layout.mjs`) | Regenerar después de implementar. |

---

## 6. Decisiones tomadas donde el pedido era ambiguo

1. **Divulgación de IA**: se quita el subtítulo, pero se añade una etiqueta "IA" fija en la Perla y su nombre accesible. La divulgación de AWA-221 sigue cumplida sin alargar el header.
2. **La burbuja flota** (posición absoluta) sobre el borde superior del compositor. No reserva espacio: así no hay salto de layout al aparecer cada pocos minutos, y es transitoria y descartable.
3. **"De vez en cuando"**: 1,2 s al entrar, visible 7 s, repite cada 5 min, máximo 3 veces por tip y sesión, y un tip nuevo sale a los 0,8 s. Así es perceptible sin volverse spam.
4. **"¿En qué te ayudo hoy?" (`ask`) nunca sale como burbuja**: no es una novedad, y el compositor ya cumple ese papel.
5. **La llamada minimizada es persistente**: es el control para restaurarla, no una sugerencia.
6. **Sin skeleton en la burbuja**: una burbuja "cargando" que salta sola es ruido.
7. **Pinned strip eliminado**: con ~96 px, "Para ahora" ya es corta. Fijarla duplicaba los destinos y la lógica de foco.
8. **"Producto para adelgazar"**: no hay un tipo de producto así. La etiqueta cambia con el objetivo verificado "Bajar de peso" y el destino es el mismo `SupplementsSheet`. El copy es neutro ("Registrar producto" + "control de peso" en el `aria-label`) para no hacer afirmaciones de eficacia en una app de salud (revisión de tienda).
9. **Fallback de (a) sin módulo**: "Registrar comida", en vez de una tile muerta o de un hueco en la rejilla.
10. **Síntomas**: la hoja reutiliza el reporte real de efectos (`treatmentId: null` permitido), que el equipo de salud sí ve. El cierre del día queda como fallback porque solo admite un registro al día.
11. **Peso**: no se expone `WeightRecordModal` a pacientes porque el backend responde 403 a propósito. El registro va por el cierre del día y el gap queda documentado (§4).
12. **IMC sin juicio clínico**: chip neutro (sin rojo ni verde), delta neutro y nota de que el IMC es una referencia. Sigue el criterio de `WeightEvolutionSection`.
13. **Agua/Kcal**: fuera de la tarjeta, en una tira propia justo debajo. La tira es pulsable hacia Nutrición ▸ Hoy, así que conserva la entrada a hidratación.
14. **Icono "Hoy te queda"**: `checkboxOutline`, porque es una lista de pendientes. No es regalo ni cofre, que ya significa recompensa.
15. **Pasos del protocolo**: conservan su círculo porque codifica el estado (hecho, siguiente, pendiente). Se aligeran: sin halo, 40 px. Quitar el disco solo aplica a "Para ahora".

### Riesgos

- **El peso del cierre no llega a `metrics-history`**. El IMC une las dos fuentes en cliente, y si difieren en el mismo día gana el cierre. Si el backend implementa el gap 1, hay que simplificar `useHomeBodyWeight`.
- **`EmergencyContactSection` dentro de un sheet**: verificar el teclado (`ionic-forms`) y el `canDismiss` mientras guarda. Si el sheet se cierra con el gesto durante el guardado, el toast llega igual.
- **`fixedSlotPlacement`**: al quitar la tira fija, comprobar que `IonRefresher slot="fixed"` sigue funcionando (es su uso normal).
- **Assets huérfanos** (`home-v2/food|exercise|sleep.webp`, `explore/water.webp` en Para ahora): borrar solo si un grep confirma que nada más los importa.
