# Burbuja de Vita en el shell

El módulo propone una frase cuando ya tiene datos y la pantalla está activa. El shell dibuja y anuncia un único globo junto al orbe flotante. Importa desde `src/features/wellness/vita` o directamente desde `src/features/wellness/vita/vita-bubble`.

```ts
import { vitaBubble } from "../vita";

type VitaBubbleMessage = {
  id: string;
  source: VitaModuleId;
  text: string;
  action?: { prompt: string };
};

vitaBubble.say(message); // devuelve () => void para cancelar la propuesta
```

| Pantalla | source |
| --- | --- |
| Inicio | `"home"` |
| Nutrición | `"diet"` |
| Ejercicio | `"exercise"` |
| Protocolo | `"protocol"` |
| Perfil | `"profile"` |

Usa el mismo `source` que en `VitaEntry`. Conserva esa entrada, el resumen y los controles del módulo. Retira cualquier copia de la frase, avatar o aviso de Vita de la vista. Los errores, avisos de seguridad y acciones necesarias siguen en su interfaz habitual.

```tsx
useEffect(() => {
  if (!active || !ready) return;
  return vitaBubble.say({
    id: "exercise.today",
    source: "exercise",
    text: t("¿Revisamos tu sesión?"),
    action: { prompt: t("Ayúdame a revisar la sesión de hoy.") },
  });
}, [active, ready, t]);
```

- Usa un identificador estable y sin datos personales. Traduce en origen. Escribe una sola frase breve, idealmente de hasta 36 caracteres. El globo muestra hasta dos líneas y VoiceOver lee la frase completa.
- Al tocar se abre el chat del módulo. El contexto queda visible con la frase y, si hay `action`, la pregunta sugerida. El usuario decide si la usa. Se conserva cualquier borrador y nunca se envía un mensaje automáticamente.
- Devuelve la función de cancelación desde el efecto. El shell agrupa repeticiones de `source` e `id`, espera si hay una hoja o llamada y descarta el resto de la cola tras mostrar una frase en esa visita. Cambiar de pantalla descarta las propuestas pendientes. No uses temporizadores ni reintentos en el módulo.
- La X o un deslizamiento cierran el globo. La propuesta vive en memoria, sin persistencia ni cambios de API de red.

## Voz · contrato R12 y U17

El shell exporta `openVita` desde `src/features/wellness/vita/open-vita.ts` y desde el índice de Vita. Al tocar el orbe se ejecuta de forma síncrona dentro del gesto del usuario.

```ts
type VitaVoiceRequest = {
  mode: "voice";
  autoStart: true;
  context: { source: VitaModuleId; screen: string };
};

openVita({ mode: "voice", autoStart: true, context });
```

El shell emite en `window` un `CustomEvent<VitaVoiceRequest>` cancelable llamado `vita:open`, con la solicitud en `detail`. Devuelve `true` si U17 lo acepta. El contexto identifica la vista sin incluir datos clínicos ni texto libre. En un flujo guiado, `screen` conserva la pantalla de AppContext (por ejemplo, `home` o `prof`) y `source` identifica el módulo visible (`assessments` o `goal`).

**ios-exercise (U17)** registra un solo receptor al montar su gestor de voz, disponible antes del primer toque, y lo retira al desmontar. Validar la solicitud y llamar a `preventDefault()` sincrónicamente antes de cualquier espera. U17 inicia o recupera la sesión, gestiona permisos y hace que Vita salude primero con el contexto actual. El receptor debe evitar sesiones dobles. Mientras no haya receptor, el shell abre la llamada existente con `openVoice()`. Una llamada minimizada se restaura directamente.

```ts
function receive(event: Event) {
  const { detail } = event as CustomEvent<VitaVoiceRequest>;
  if (detail?.mode !== "voice" || detail.autoStart !== true) return;
  event.preventDefault();
  startOrResumeVoice(detail.context);
}
window.addEventListener("vita:open", receive);
return () => window.removeEventListener("vita:open", receive);
```

Mantener pulsado o usar Mayús+Enter abre el chat de texto. Arrastrar solo cambia la posición. Tocar el globo abre el chat con la propuesta.
