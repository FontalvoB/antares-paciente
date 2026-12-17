# Arte de Explorar

Objetos 3D y fotos exportados de Figma (P2 · 11 y 02 · Accesos), salvo lo indicado abajo.

| Archivo | Origen |
|---|---|
| `supplements.webp` | Frasco perlado con cápsulas (AWA-233). Generado el 2026-12-16 con IA de Figma (modelo gpt-image-2.5-flare), fondo blanco recortado con Vision de macOS (`VNGenerateForegroundInstanceMaskRequest`), 256 px, WebP con alfa. |

La misma imagen se usa, recortada igual, en `../quick-access/quick-supplements.webp` (512 px con margen, WebP con
alfa) y en `../home-v2/supplements.webp` (444 × 312, sobre el lila `#f1ecfb` de Explorar) para la tarjeta del rail.

## Set perlado unificado (ICONOS-PERLA, 2026-12-17)

Generadas el 2026-12-17 con IA de Figma (modelo gpt-image-2.5-flare) en el archivo «Agentic Wellness · Ilustraciones de módulos», sobre fondo blanco, y recortadas con Vision de macOS (`VNGenerateForegroundInstanceMaskRequest`), máscara erosionada 2 px y bordes sin blanco. Encuadre normalizado por la caja del objeto, centrado con margen igual (ICONOS-PERLA). Estilo común: objeto 3D único de nácar iridiscente pastel (lila, rosa y celeste sobre base morada), luz suave desde arriba a la izquierda, vista 3/4, sin texto ni contorno.

| Archivo | Objeto | Encuadre |
|---|---|---|
| `vitals.webp` | Reloj con corazón (copia de `../modules/step-vitals.webp`) | 288 px, objeto al 92 %, alfa |
| `nutrition.webp` | Ensalada en cuenco perlado | 184 px, 92 %, alfa |
| `medications.webp` | Dos cápsulas lila y celeste | 185 px, 92 %, alfa |
| `water.webp` | Vaso alto con agua y hoja (Protocolo); segunda generación, la primera era demasiado pálida | 256 px, 92 %, alfa |
| `cuestionarios.webp` | Portapapeles perlado con lista y lápiz (reemplaza al gris) | 256 px, 92 %, alfa |
| `community.webp` | Tres figuras de personas | 192 px, 92 %, alfa |
| `podcast.webp` | Audífonos | 288 px, 92 %, alfa |
| `academy.webp` | Libros con birrete | 288 px, 92 %, alfa |
| `sleep.webp` | Almohada con luna | 288 px, 92 %, alfa |
| `podcast-feature.webp` | Audífonos sobre el lila `#f3f1fc` | 840 × 560, objeto al 78 % del alto |

`siren.webp` (SOS) conserva el rojo a propósito: es la única señal de urgencia y no debe confundirse con el resto.
Vitales, Podcast, Academia y Dormir pasan de `kind: "photo"` a `"object"` en `capabilities.ts` (ya no son fotos).
