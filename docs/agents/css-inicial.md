# CSS inicial del shell · REV-abb41326-18

El 13 de diciembre de 2026 comparé el build de producción de `39bde53b` con el mismo código tras separar los estilos. El informe original medía 1 188 303 B antes de las correcciones de accesibilidad. Uso como referencia inmediata la versión que ya las incluye.

| Recurso en bytes | Antes | Después |
| --- | ---: | ---: |
| global.css fuente | 946 303 | 817 487 |
| index CSS compilado | 1 191 279 | 1 083 273 |
| CSS diferido de Comunidad | 6 172 | 74 691 |
| CSS diferido de Medicación | 8 482 | 48 070 |

El inicio carga 108 006 B menos (9,1 %). Vite estima 215,54 kB y 197,32 kB con gzip. Cada entrada diferida importa primero sus reglas base y luego la página con sus ajustes específicos. Las utilidades, los selectores mixtos y las animaciones compartidas siguen en las hojas iniciales. PostCSS encontró las mismas 7 280 reglas al comparar selector, declaraciones y condición contenedora, con sus repeticiones.

Para REV-abb41326-17, las reglas base de las pestañas ya están en `src/theme/medications.css`.

## Tiempos

Medianas en ms con Chromium y Playwright. Builds locales de Vite con el mismo fixture de kan173, suplementos activos, es-CO, 375 × 812 y movimiento reducido. En cada par alterné el orden, abrí un contexto nuevo por carga y descarté dos pares de calentamiento. En Inicio no aparecieron enlaces a las dos hojas diferidas.

| Medición | Antes | Después |
| --- | ---: | ---: |
| Primer contenido visible, 10 pares | 226 | 236 |
| Cabecera de Inicio en el DOM, 10 pares | 286,5 | 293,0 |
| Primer contenido visible, 16 pares sin build propio en curso | 348 | 372 |
| Cabecera de Inicio en el DOM, 16 pares sin build propio en curso | 443,4 | 487,6 |
| Análisis y aplicación de la hoja aislada, 30 pares | 37,9 | 35,2 |

El procesamiento aislado bajó 2,7 ms. Lo medí con CSSStyleSheet.replaceSync, adopción de la hoja y lectura de offsetWidth en un documento mínimo con cabecera y dock, tras cuatro pares de calentamiento. **El arranque completo fue más lento en las dos series**. La carga de la Mac varió durante las pruebas. Estos números no acreditan una aceleración del arranque ni miden un iPhone físico.

## Entrada y regreso

Desde Inicio abrí Perfil y la pantalla correspondiente, regresé a Inicio y repetí la ruta. En ambas apariencias un MutationObserver comprobó que la hoja ya estaba presente al montar la raíz de cada pantalla. Los valores iniciales de display, fondo y padding coincidieron con la referencia. Las ocho capturas de entrada y regreso coincidieron píxel por píxel al detener las animaciones para la comparación de Comunidad en oscuro, donde inicialmente variaron 66 píxeles de la cabecera. Evidencia local en `screenshots/2026-12-13/css-*` y `fixed-css-*`.

En agent-shell-large, con el build nativo y la sesión de prueba, repetí con AXe los recorridos Inicio → Perfil → Comunidad → Inicio e Inicio → Perfil → Medicación → Inicio en claro y oscuro. WebKit confirmó las cuatro entradas con ancho de 440 pt y las cuatro vueltas a Inicio. No cambié registros.
