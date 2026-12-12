# Barra de interacción y prueba de «tocar todo»

Pedido del usuario (2026-12-12), después de usar la app en su iPhone: «le doy click a varias cosas y encuentro
cosas feísimas: textos planos sin formato ni íconos, expandidos sin animación, botones sin transición, las
imágenes del ejercicio se desbordan, al tocar no pasa nada. Quiero que se vea moderno, bello y organizado».

Una pantalla que se ve bien en la captura estática NO está terminada. Está terminada cuando **cada cosa
tocable** fue tocada en el simulador y lo que aparece también cumple esta barra.

## Prueba obligatoria: tocar todo

Por cada pantalla del módulo:

1. Haz el **inventario de tocables** (botones, filas, chevrons, chips, tabs, tarjetas, links, sheets, el orbe)
   y anótalo en `UX_MAP.md` → sección del módulo → «Tocables».
2. Toca cada uno con AXe en el simulador (`axe tap -x -y --udid`), en estado ideal y al menos en un estado
   vacío o de error. Captura lo que aparece: `screenshots/<fecha>/tap/<modulo>-<tocable>-<large|small>.png`.
   Para animaciones, graba un video corto: `xcrun simctl io <UDID> recordVideo --codec h264 <ruta>.mp4`
   (Ctrl+C a los 3 s) y revisa los cuadros con `ffmpeg -i x.mp4 -vf fps=10 frames/%02d.png` si está instalado.
3. Juzga cada resultado con la lista de abajo. Lo que falle es una tarea; corrígela y vuelve a tocar.

## Lo que debe cumplir cada interacción

**Respuesta al toque**
- Todo tocable tiene estado presionado visible: escala 0.97 y/o fondo `--ui-surface-pressed`, 100–150 ms.
- Lo que parece tocable lo es, y lo que es tocable lo parece (chevron, color de acción, superficie propia).
  Filas tocables: fondo de tarjeta, área ≥ 44 pt, chevron a la derecha.
- Háptico ligero (`@capacitor/haptics`, ya instalado si existe en package.json; si no, no lo agregues) al
  completar una acción (Lo comí, vaso de agua, paso hecho, ejercicio terminado).

**Expandir y contraer**
- Altura + opacidad animadas, 200–260 ms, `ease-out`; el chevron rota 180°. Nunca un salto seco.
- El contenido expandido NO es texto plano: título corto, íconos o imágenes (alimentos con `src/assets/foods/`,
  pasos con `src/assets/modules/`), datos como chips o mini-barras, máximo 2 líneas de texto corrido, y la
  acción principal como botón claro.
- Solo un expandido abierto por lista (abrir otro cierra el anterior), salvo que el diseño diga lo contrario.

**Sheets y modales**
- Entrada con deslizamiento desde abajo (usa `IonModal` con breakpoints) y fondo atenuado.
- Opciones como tarjetas ricas: imagen o íconos de sus elementos, nombre corto, diferencia clave destacada
  («+0 kcal», «más proteína»), estado seleccionado visible, un CTA primario fijo abajo. Nada de cajas con
  borde fino y lista de texto separada por «·».

**Transiciones**
- Entre pantallas y pestañas: fundido/deslizamiento 200–300 ms. Cambios de estado (pendiente → hecho):
  check que aparece con escala + color, contador que anima su número.
- Reduce Motion: todo se reemplaza por fundidos cortos o nada.

**Imágenes**
- Toda imagen vive en una caja de proporción fija (`aspect-ratio`) con `object-fit: contain` y
  `overflow: hidden`; el fundido entre cuadros de un ejercicio se hace con las dos imágenes apiladas en la
  misma caja (position absolute, inset 0), nunca cambiando el flujo. Nada se desborda ni empuja el layout.

**Tipografía y orden**
- Jerarquía de 3 niveles por bloque como máximo (título, dato, apoyo). Números importantes grandes.
- Nada de párrafos de 3+ líneas en una tarjeta: resúmelos o muévelos detrás de «Por qué».
- Disclaimers y avisos legales: una línea pequeña con ícono, al final de su bloque, nunca huérfanos.

## Vita acompaña (para todos los módulos)

El orbe de Vita debe sentirse presente en cada módulo: un mensaje contextual corto según los datos del
usuario (lo que falta hoy, racha, sueño o dolor registrados, la comida que toca, la sesión del día), que
aparece con animación cerca del orbe y se puede tocar para abrir la conversación con ese contexto, o cerrar.
Máximo uno a la vez, nunca tapa el CTA principal, se recuerda si el usuario lo cerró hoy. La implementación
global la hace el agente de Vita (`src/features/wellness/vita/`); los módulos solo exponen el mensaje.
