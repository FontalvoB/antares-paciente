# PERF · Perlas del chat · 2026-12-12

Medí las ejecuciones con React y happy-dom. Extraje el cuerpo de ChatPearl del panel antes y después del cambio, conté entradas al cuerpo y llamadas a VitaPearl con un doble de prueba. Monté dos perlas con expresión, tema y preferencia de movimiento constantes. Excluí el montaje y forcé un commit por cada carácter de «Hola Vita».

| Nueve cambios del borrador | Antes | Después |
| --- | ---: | ---: |
| ChatPearl | 18 | 0 |
| VitaPearl | 18 | 0 |

El límite de memoización está en ChatPearl, antes de crear el elemento de respaldo. Si cambian expresión, tema o movimiento reducido, React sigue actualizando ambas instancias. El test PERF de vita-panel-pearl.test.tsx usa el panel real y cuenta las llamadas a VitaPearl tras abrirlo vacío. El recuento mide trabajo de React, sin estimar el tiempo de GPU.

## Panel completo tras integrar el shell

Comparé el panel real de e76654cd con el mismo panel tras aislar el borrador. Vitest montó el chat vacío, reinició los contadores y escribió «Hola Vita» en nueve cambios independientes. Se contó la llamada a useMotionPrefs que VitaPanel hace una vez por ejecución. El control previo exigió nueve y pasó. La regresión exige cero, verifica que el campo contiene el texto y vuelve a abrir el panel tras cerrarlo.

| Durante las nueve pulsaciones | Antes del aislamiento | Después |
| --- | ---: | ---: |
| Ejecuciones de VitaPanel | 9 | 0 |
| Llamadas a VitaPearl desde el panel | 0 | 0 |

El borrador pertenece al panel y a su cuenta y módulo. Solo el campo con su botón y la sugerencia cuando cambia entre vacío y ocupado se suscriben. La memoización de ChatPearl protege también a VitaPearl sin alterar el orbe compartido.

En la prueba U14 de 64 turnos, ocho cambios de texto tardaron entre 0,51 y 1,21 ms cada uno en happy-dom. Hubo cero reprocesamientos del historial al escribir, un render de respuesta para 32 fragmentos simultáneos y 53,15 ms hasta el indicador. Estos tiempos son de la prueba de React y no miden el teclado de iOS.
