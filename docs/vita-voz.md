# Voz de Vita

VitaWakePlugin.swift exige permiso de micrófono y reconocimiento local. Intenta es-CO según idioma y luego otros locales disponibles. Renueva a los 50 segundos y al terminar el reconocimiento. Interrupción y segundo plano pausan el audio. Un error de sesión, un formato de entrada inválido o falta de modelo local devolvían unavailable y VitaWake.tsx borraba la preferencia. Es una causa comprobada en código. Falta identificar el evento del dispositivo reportado.

El host ahora reintenta con espera limitada, conserva la preferencia y vuelve a probar al regresar al primer plano. La pulsación larga pausa la detección. En iOS usa dictado local con texto parcial y en navegador usa Web Speech. Se revisa el texto y se envía explícitamente. La respuesta utiliza el sintetizador del sistema. Si no hay reconocimiento queda el chat escrito.

En iPhone físico verificar autorización inicial, denegación, silencio, ruido, es-CO e inglés, renovación después de 50 s, auriculares, interrupción, bloqueo, cambio de pantalla, SOS y llamada. Confirmar un solo envío, reproducción y corte al cerrar. Comprobar que no se reproduce una respuesta anterior.
