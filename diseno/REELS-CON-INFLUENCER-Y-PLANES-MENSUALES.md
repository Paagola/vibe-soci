# Reels con influencer virtual y planes mensuales

Propuesta del 30/11/2026 para `feat/reel-fase9`. Pendiente de implementar y medir con encargos reales.
«HeyGen 8» se interpreta aquí como Avatar 6 con 8 segundos visibles por reel. El catálogo oficial consultado documenta Avatar 6 Turbo y Pro.

## Flujo propuesto

- Usar un influencer ficticio recurrente por marca, con foto maestra de Nano Banana Pro, look y voz aprobados. Colocarlo en el gancho, una recomendación o el cierre. Usar Magi 2 para cortes de cocina, emplatado, vertidos y producto.
- Aprobar el guion y generar una locución completa en español de España. Comparar dos voces de catálogo nativas de España en ElevenLabs v4 con una voz pública de HeyGen. En HeyGen, abrir Avatars > Voices > Public voices y filtrar por España. Usar el mismo guion en las tres pruebas, con nombres de platos, pausas y entonación conversacional. Guardar el ID y los ajustes de la voz elegida.
- Marcar en la locución los intervalos en los que se ve al influencer y enviar a Avatar 6 solo esos fragmentos de audio, con el mismo look. En un reel de 20 s, el avatar puede salir de 0 a 4 s y de 16 a 20 s, con Magi de 4 a 16 s. La misma locución se oye durante los 20 s.
- Montar el vídeo y la locución original en FFmpeg. Alinear cada toma con el intervalo de audio que la generó, evitar que suene dos veces el audio del avatar y bajar la música durante la voz. Mantener los rótulos y subtítulos en el montaje de SOCIETY.
- Si se aprueba la integración, actualizar la regla de [AGENTS.md](../AGENTS.md) que reserva el vídeo a Magi 2. Ampliar el contrato de plano, el tablero de activos y las aprobaciones de la comanda para registrar proveedor, look, voz, guion, duración y gasto. El montador admite pistas de voz. La comanda de fase 9 solo le pasa música y deberá añadir la pista de locución.
- Reutilizar las paradas humanas y la regeneración localizada. Persistir la huella de la foto y el audio, el ID remoto y la clave de idempotencia. Ante un cambio de guion, comprobar qué fragmentos de audio y posiciones han cambiado para regenerar solo las tomas afectadas. Mantener el gasto de los intentos anteriores en el total.

## Consumo y coste en la salida de cada generación

- Mostrar en la consola, en la comanda y en el registro de entrega el coste estimado antes de enviar y el coste facturado cuando se pueda conciliar. Desglosar por proveedor, modelo, tramo, intento e ID remoto. Registrar segundos solicitados, generados, facturados cuando estén disponibles y usados en el montaje.
- HeyGen Avatar 6 en API cobra por segundo generado. Turbo cuesta 0,05 USD/s y Pro 0,10 USD/s a la tarifa de referencia usada para 1080p con servicio estándar. Dos tomas de 4 s cuestan 0,40 USD en Turbo o 0,80 USD en Pro. Si se repiten ambas, 0,80 USD o 1,60 USD acumulados. Confirmar la tarifa, el redondeo y los débitos con el panel de la cuenta en el piloto.
- Los créditos de HeyGen Studio y los tokens de Gemini son unidades distintas. En Studio, 8 s a 1080p equivalen teóricamente a 2,67 créditos Turbo o 5,33 Pro, a razón de 20 y 40 créditos por minuto. Registrar el débito real si se prueba Studio. En la API mostrar USD y segundos, y solo mostrar créditos si el proveedor devuelve esa cifra. Dejar los tokens de HeyGen como «no aplica».
- Gemini debe mostrar tokens de entrada, salida de texto y salida de imagen según el registro de uso, modelo, tarifa y coste. Nano Banana Pro 2K presupuesta 1.120 tokens de salida de imagen por fotograma, equivalentes a 0,1344 USD de salida. Añadir el consumo de entrada y texto que corresponda.
- Magi 2 se presupuesta a 0,08 USD por segundo solicitado. En el ejemplo, 12 s cuestan 0,96 USD y un control aparte de 4 s cuesta 0,32 USD. Verificar la duración facturada de cada bruto y el efecto de la duración mínima por plano.
- ElevenLabs v4 se presupuesta a 0,08 USD por 1.000 caracteres. Una locución de 300 caracteres equivale a 0,024 USD por versión, antes del coste fijo del plan si aplica. Sumar solo las locuciones generadas y reutilizar el audio aprobado.
- La salida estimada del reel Turbo mostraría 8 s de HeyGen por 0,40 USD, 12 s de Magi más un control de 4 s por 1,28 USD y 300 caracteres de ElevenLabs por 0,024 USD. El subtotal sería 1,704 USD antes de Gemini. Añadir los tokens y el coste de Gemini medidos para el encargo y presentar el total en USD y EUR con el tipo de cambio fechado. Los importes facturados quedan pendientes de conciliación hasta tener evidencia.

## Pruebas pendientes

- Piloto con una identidad ficticia y tres guiones de 8 s. Mantener la misma foto y el mismo audio y generar cada uno en Turbo y Pro. Los seis renders cuestan 3,60 USD de vídeo al precio publicado. Medir voz de España, sincronía labial, cara y voz consistentes, naturalidad del gesto y coste por toma aprobada.
- Montar un reel híbrido con voz continua y comprobar el regreso a cámara, el ritmo y el audio a volumen de móvil. Comparar a ciegas Turbo y Pro en el montaje final.
- Probar reanudación tras un fallo, reintento sin duplicar el envío, regeneración de un solo plano y conciliación con el panel. Medir segundos descartados, coste de los intentos, minutos de revisión y coste real por pieza entregada antes de publicar los planes.

## Planes comerciales propuestos para un local

Precios mensuales sin IVA. Carruseles de cinco láminas, historias estáticas y reels de hasta 20 s con hasta 8 s visibles de Avatar 6 Turbo. Producción sobre un perfil de marca y una identidad aprobados. Entrega de piezas listas para publicar, con aprobación del cliente y una ronda de ajustes de texto o montaje por pieza. Presupuestar por separado los cambios de concepto tras la aprobación y la creación inicial de una identidad a medida.

| Plan | Precio mensual sin IVA | Carruseles | Historias | Reels | Coste de IA | Saldo antes de operación |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Inicio | 29 € | 2 | 4 | 2 | 12,1–13,1 € | 15,9–16,9 € |
| Semanal | 49 € | 4 | 4 | 4 | 21,8–23,8 € | 25,2–27,2 € |
| Activo | 79 € | 6 | 8 | 8 | 39,3–43,3 € | 35,7–39,7 € |

- Inicio cubre dos momentos del mes. Semanal da un reel, un carrusel y una historia por semana en un calendario de cuatro semanas y es el plan de referencia. Activo cubre dos reels por semana en ese mismo calendario. Los cupos se definen por mes.
- El modelo usa 2,15 EUR por carrusel de cinco láminas, basados en los 2,35 USD previstos en modo ahorro con un 30 % de colchón. La historia estática se presupuesta provisionalmente a 0,60 EUR y el reel Turbo a 2,70–3,20 EUR. Toma como referencia el cambio del BCE del 27/11/2026, con 1 EUR = 1,0957 USD. El coste por reel presupone avatar preparado, fotogramas, control, voz, modelos y un 30 % para repeticiones. A 50 EUR de gasto de IA, cuatro carruseles y cuatro historias dejan capacidad para unos 12–14 reels mensuales.
- La reserva provisional de 5, 8 y 12 EUR por plan cubre cobro, infraestructura y revisión. Quedarían 10,9–11,9 EUR en Inicio, 17,2–19,2 EUR en Semanal y 23,7–27,7 EUR en Activo, antes de costes fijos generales. Validar durante el piloto el modo ahorro y el tiempo de revisión por carrusel. Ajustar cupo o precio si el gasto real supera lo presupuestado.

## Referencias de tarifas y flujo

- [Automatización y precios](AUTOMATIZACION-Y-PRECIOS.md)
- [Flujo de construcción del sistema de reels](reel/PROMPT-CONSTRUCCION-SISTEMA-REELS.md)
- [Registro de pruebas y tarifas de Magi](reel/REGISTRO.md)
- [Documentación de Avatar 6](https://developers.heygen.com/docs/models/avatar-6)
- [Catálogo de modelos de HeyGen](https://www.heygen.com/models)
- [Tarifas de HeyGen por API](https://www.heygen.com/es-mx/blog/ai-video-generator-pricing)
- [Uso de Avatar 6 y créditos en Studio](https://help.heygen.com/en/articles/18491569-how-to-use-avatar-6-vi-in-heygen)
- [Biblioteca de voces de HeyGen](https://help.heygen.com/en/articles/9834925-how-to-get-started-with-voices)
- [Tarifas API de ElevenLabs](https://elevenlabs.io/pricing/api)
- [Tipo de cambio EUR/USD del BCE](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/eurofxref-graph-usd.en.html)
