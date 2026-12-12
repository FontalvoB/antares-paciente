# TASKS.md — fuente de verdad del agente builder

Formato (una línea por tarea, la primera `- [ ]` es la siguiente):

```
- [ ] P1 · protocol · Título corto — criterio de hecho verificable (pantalla, tamaño, modo)
- [x] P1 · protocol · … — commit abc1234 · capturas screenshots/2026-12-11/protocol-hoy-*
- [!] P2 · nutrition · … — BLOQUEADA: ver BLOCKERS.md
```

Prioridad: `P0` = hallazgo alto del revisor / app rota · `P1` = Protocolo · `P2` = Nutrición ·
`P3` = Ejercicio · `P4` = resto de módulos e inconsistencias globales.
Un módulo a la vez: no se empieza P2 hasta que P1 esté completo y verificado (salvo P0).

## P0 — Revisión (las añade el revisor)

## P1 — Protocolo

Auditoría 2026-12-11 (capturas en `screenshots/2026-12-11/audit/protocol-*` y `home-*`). Verificación: `npx playwright test -c playwright.iosui.config.mjs` (ver BLOCKERS.md: simulador sin automatización de toques).

- [x] P1 · protocol · CTA sólido sin gradiente ni píldora — `.wp-primary` usa `--ui-primary` sólido y `--ui-radius-sm`; sin `--wm-cta`; altura ≥ 48; large/small, claro — commit f9cf1da8 · capturas screenshots/2026-12-11/protocol-{hoy,parcial}-*-light.png
- [x] P1 · protocol · Fuentes del protocolo en `rem` (conversión hecha; escalar en el dispositivo depende de la tarea P4 de puente Dynamic Type y de verificar al 200 % en agent-small) — commit 70761807 · capturas screenshots/2026-12-11/protocol-*-small-light-text200.png
- [x] P1 · protocol · Por qué importa cada paso — contenido local `protocol-content.ts` (qué hacer hoy + por qué en 1–2 líneas + un consejo) para los 5 pasos, en es/en; el paso siguiente lo muestra y las filas al desplegarse; sin lenguaje clínico ni promesas — commit 43cf49c4 · capturas screenshots/2026-12-11/protocol-{hoy,fila-abierta}-*-light.png
- [x] P1 · protocol · Resumen con «qué sigue» — la tarjeta de resumen dice en una frase cuántos pasos faltan y cuál sigue (o «Día completo»), leída por VoiceOver; small sin desbordes — absorbida por rediseño
- [x] P1 · protocol · Lista estable en orden del plan — el siguiente paso se destaca arriba pero las filas mantienen el orden Ejercicio→Cofre; descripciones de fila en 2 líneas sin «…» en small — absorbida por rediseño
- [x] P1 · protocol · Un solo indicador de hecho — paso hecho: ícono con check en `--ui-success-soft`/`--ui-success`, sin el segundo check verde a la derecha ni la tesela con degradado; contraste ≥ 3:1 del ícono — absorbida por rediseño
- [x] P1 · protocol · Filas hechas sin espacio muerto — al desplegar Dieta/Vitales hechos, «Abrir módulo» es una acción compacta alineada a la izquierda (≥ 44 pt) sin el hueco de ~80 pt actual — absorbida por rediseño
- [x] P1 · protocol · Háptica al completar — `haptics.light()` al completar un paso y `haptics.success()` al completar el día / abrir el cofre (nunca en scroll); test unitario que verifica las llamadas — absorbida por rediseño
- [x] P1 · protocol · Cierre del día con celebración sobria — con 5/5, una tarjeta «Día completo» arriba de la lista (anillo lleno, puntos del día, CTA «Cerrar el día») en lugar de quedar bajo el pliegue; entra con fundido ≤ 200 ms y sin movimiento con Reduce Motion — absorbida por rediseño
- [x] P1 · protocol · Cofre sin alerta genérica — la recompensa del cofre se muestra en la tarjeta del cofre/cierre (puntos ganados + «Vuelve mañana») en lugar del `IonAlert` «¡Cofre abierto!»; anunciado con `role="status"` — absorbida por rediseño
- [x] P1 · protocol · Semana visible — fila de 7 días (L–D) con los días cumplidos según `rewards.history`; oculta si no hay historial; etiquetas accesibles «lunes, completado»; tono sin culpa para días sin completar — absorbida por rediseño
- [x] P1 · protocol · Racha compasiva — con racha 0 o rota, microcopy de inicio amable («Hoy cuenta como un buen comienzo») en vez de ocultar; sin lenguaje de castigo; es/en — absorbida por rediseño
- [x] P1 · protocol · Estado de error útil — tarjeta con ícono, título, explicación y `IonButton` «Reintentar» (≥ 44 pt); los puntos muestran «No disponible» (no «—») para VoiceOver; captura `protocol-error` — absorbida por rediseño
- [x] P1 · protocol · Estado de carga — mientras `!ready`, skeleton del resumen y de los pasos (sin CTA deshabilitados sin explicación); respeta Reduce Motion — absorbida por rediseño
- [x] P1 · protocol · Paso emocional claro — opciones Bien/Normal/Bajo con `IonIcon` + etiqueta, 44 pt, estado seleccionado visible; enlace secundario al check-in completo existente — absorbida por rediseño
- [x] P1 · protocol · Anuncio accesible al completar — región `aria-live="polite"` con «Ejercicio hecho. Te faltan 3 pasos»; el toast de puntos no tapa el compositor de Vita — absorbida por rediseño
- [x] P1 · protocol · Burbuja de Vita no tapa contenido — el final del scroll (aviso legal y CTA) queda visible por encima del compositor y la burbuja en large/small — absorbida por rediseño
- [x] P1 · protocol · Migrar a tokens `--ui-*` — `wellness-protocol.css` sin hex sueltos ni `--wm-*`/`--aw-*`/`--wellness-*`; borrar reglas muertas (`.wp-hero` con degradado, `.wp-back`, `.wp-progress`, `.wp-day`); capturas idénticas o mejores — absorbida por rediseño
- [x] P1 · protocol · Entrada desde Inicio — en `HomeProtocolSteps` el paso siguiente se nombra en texto («Sigue: Vitales»), áreas táctiles ≥ 44 pt y el FAB SOS no tapa «Actividad completa» en small — absorbida por rediseño
- [x] P1 · protocol · Regresión del módulo — pasada completa large/small, claro/oscuro, texto 200 %, estados vacío/carga/error/parcial/completo; capturas en `screenshots/<fecha>/protocol-regresion-*` — absorbida por rediseño

### Rediseño del Protocolo (2026-12-11, pedido del usuario: «que se entienda en 3 segundos qué hago ahora y por qué»)
Mapa y contrato: `UX_MAP.md` §Protocolo. Verificación: escenarios de `e2e/fixtures/protocol-states.mjs` + simulador real (día 40).

- [x] P1 · protocol · R1 Identidad por paso — tokens `--ui-step-*` (contraste ≥ 4.5:1 anotado) + ilustraciones SVG propias de los 5 pasos que usan tokens (sin hex en componentes) — 991778dd
- [x] P1 · protocol · R2 Escenarios de estado — fixture `protocol-states.mjs` (día 1 sin empezar, día 40 parcial con racha 0, racha alta, cofre listo, día completo, día cerrado, error, carga lenta) y capturas de todos en large/small — 9c8e7772 · `IOSUI_SHOTS=screenshots/2026-12-11/redesign npx playwright test -c playwright.iosui.config.mjs protocol-states`
- [x] P1 · protocol · R3 Pantalla nueva — anillo de 5 segmentos con «N de 5», frase de estado («Te falta 1 paso: Emocional»), racha compasiva, puntos y semana de 7 días; tarjeta «Ahora» con ilustración y una sola acción primaria por estado (paso, cofre, cierre, cerrado); Emocional con caras como acción; «Por qué importa» bajo demanda; lista «Tu día» en orden del plan con camino visual; sin `IonAlert` del cofre — e87941c7 · real: `screenshots/2026-12-11/protocol-real-despues-large-light.png`
- [x] P1 · protocol · R4 Carga y error — skeleton del anillo y de «Ahora»; error con ícono, explicación y «Reintentar»; capturas de ambos — e87941c7 (sin datos del servidor no se muestra un 0/5 inventado)
- [x] P1 · protocol · R5 Feedback — háptica ligera al marcar un paso y de éxito al abrir el cofre/cerrar el día; anuncio `aria-live` «Ejercicio hecho. Te falta 1 paso»; Reduce Motion sin desplazamientos — e87941c7
- [ ] P1 · protocol · R6 CSS limpio — el protocolo usa solo `--ui-*`/`--motion-*` y `rem`; reglas antiguas de `wellness-protocol.css` que ya no usa nadie, eliminadas (diet/vitals siguen intactos)
- [ ] P1 · protocol · R7 Entrada desde Inicio — el paso de ahora se nombra en texto y los pasos usan el color/ícono de su paso; el FAB SOS no tapa «Actividades completadas» en small
- [ ] P1 · protocol · R8 Verificación real y regresión — simulador agent-large y agent-small con la cuenta (día 40), claro/oscuro, texto grande; capturas `protocol-*-despues-*`


## P2 — Nutrición

Auditoría inicial (capturas `screenshots/2026-12-11/audit/nutrition-*`): se re-audita en detalle al empezar el módulo.

- [ ] P2 · nutrition · Re-auditoría detallada — capturas de Hoy/Plan/Historial/registro con foto/manual (incluye Historial, que la primera pasada no capturó) y tareas concretas añadidas aquí
- [ ] P2 · nutrition · CTA sin gradiente — «Ver desayuno» de la sugerencia de Vita y demás CTA con `--ui-primary` sólido y radio del sistema
- [ ] P2 · nutrition · Texto que escala — `wellness-diet.css` en `rem`/`--ui-text-*`; texto 200 % en small sin cortes
- [ ] P2 · nutrition · Migrar a tokens `--ui-*` — `wellness-diet.css` (32 hex, 155 tokens legado, 19 degradados) sin hex ni legado
- [ ] P2 · nutrition · Estados completos — vacío con CTA, carga con skeleton y error con reintento en Hoy, Plan e Historial

## P3 — Ejercicio

Auditoría inicial (capturas `screenshots/2026-12-11/audit/exercise-*`): se re-audita en detalle al empezar el módulo.

- [ ] P3 · exercise · Re-auditoría detallada — sesión guiada, chequeo previo, resumen post-sesión y `src/pages/program/Exercise*`; tareas concretas añadidas aquí
- [ ] P3 · exercise · Un `h1` por pantalla — hoy la pantalla abre con «Semana 1 · Marcha suave» sin título; título «Ejercicio» + subtítulo
- [ ] P3 · exercise · CTA y héroe sin gradiente — «Empezar sesión» sólido con radio del sistema; héroe sin degradado azul-morado
- [ ] P3 · exercise · Chequeo previo accesible — el deslizador de dolor anuncia valor y rango a VoiceOver y tiene etiqueta visible; interruptores ≥ 44 pt con etiqueta asociada
- [ ] P3 · exercise · Migrar a tokens `--ui-*` y texto en `rem` — `wellness-exercise.css` sin hex ni legado; texto 200 % en small sin cortes

## P4 — Resto / global

- [ ] P4 · global · FAB SOS por encima de los overlays — hoy queda sobre el scrim de `IonAlert` (ver `screenshots/2026-12-11/audit/protocol-cofre-abierto-small-light.png`); debe quedar debajo del scrim de alertas/modales
- [ ] P4 · global · `--wm-cta` sin degradado — el token compartido de CTA (`wellness-plan-surface.css`, vitals, home) pasa a `--ui-primary` sólido
- [ ] P4 · nutrition · Código muerto con emojis — `src/pages/NutritionPage.tsx` no se importa en ningún sitio y usa emojis como íconos: confirmar y retirar
- [ ] P4 · global · Puente Dynamic Type — el WebView no sigue el tamaño de texto de iOS (no hay `-apple-system-body` ni TextZoom); hacer que `html` herede el tamaño del sistema para que los `rem` escalen en el dispositivo; verificar con texto al 200 % en agent-small
- [ ] P4 · global · Modo oscuro — hoy no existe (las capturas oscuras son idénticas a las claras); planificar como módulo aparte según DESIGN.md
