# PERF · Perlas del chat · 2026-12-12

Medí las ejecuciones con React y happy-dom. Extraje el cuerpo de ChatPearl del panel antes y después del cambio, conté entradas al cuerpo y llamadas a VitaPearl con un doble de prueba. Monté dos perlas con expresión, tema y preferencia de movimiento constantes. Excluí el montaje y forcé un commit por cada carácter de «Hola Vita».

| Nueve cambios del borrador | Antes | Después |
| --- | ---: | ---: |
| ChatPearl | 18 | 0 |
| VitaPearl | 18 | 0 |

El límite de memoización está en ChatPearl, antes de crear el elemento de respaldo. Si cambian expresión, tema o movimiento reducido, React sigue actualizando ambas instancias. El test PERF de vita-panel-pearl.test.tsx usa el panel real y cuenta las llamadas a VitaPearl tras abrirlo vacío. El recuento mide trabajo de React, sin estimar el tiempo de GPU.
