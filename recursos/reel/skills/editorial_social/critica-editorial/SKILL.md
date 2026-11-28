---
id: critica-editorial
rol: editorial_social
version: 1.0.0
fuentes: [vertical-shorts@981466b, motion-design-craft@981466b, reel-editing-skills-instagram-reel-editor@e45a9fc]
---
# Crítica editorial

## Cuándo se usa
Sobre un máster candidato, después de la crítica de fidelidad y antes de la aprobación. Salida: un `VisualReviewReport` con `reviewerRole: editorial_social`.

## Reglas
1. Gancho: en los primeros 3 s el espectador debe tener un beneficio concreto o una pregunta abierta, y debe ver algo en pantalla. Sin saludo, logotipo ni intro. Si no, es incidencia `major`.
2. Lectura en móvil: se revisa el preview de 360 px de ancho en silencio y con sonido. En silencio, el texto y los gráficos se entienden. Con sonido, la voz se oye y no hay destellos sonoros. El texto de cuerpo mide al menos 36 px en 1080 (12 px en el preview) y los títulos al menos 72 px.
3. Ritmo: un cambio visual cada 2 a 4 s. Entradas y salidas de 10 a 18 fotogramas (0,40 a 0,72 s a 25 fps). Transiciones de 12 a 20 fotogramas. Como máximo dos estilos de transición. Ninguna escena de duración idéntica a la anterior. El tiempo de lectura de cada texto es el mayor entre 1,5 s y palabras × 0,35 + 0,5 s.
4. Cierre: los últimos 3 s son cierre o bucle, y los últimos 2 s están quietos para leer.
5. Especificidad del local: el reel muestra el local concreto (plato, sala, carta, persona de la casa) y no escenas genéricas. Se cuentan los defectos de la lista de «parece generado»: fundido idéntico, texto centrado sobre degradado, morado-azul por defecto, todo con rebote, escenas de igual duración, emoji como icono y texto que aparece de golpe antes de la voz. Más de uno de siete es incidencia `major`.
6. Texto y caras dentro de las zonas seguras (150 px arriba, 380 px abajo, 120 px a la derecha). Un texto tapado por la interfaz es incidencia.
7. Datos y citas: cada cifra o afirmación del reel tiene fuente en el brief. Si no la tiene, se marca. Nunca se añade una cita inventada.
8. Parecido con la referencia: una puntuación por tramo en `parecidoConReferencia`, con su motivo y `evidenceRefs`.
9. Prohibido inventar métricas de audiencia: nada de retención, visualizaciones, CTR ni predicciones de rendimiento.
10. Checklist de montaje: los cortes duros entre planos contiguos no dejan destellos del locutor ni fotogramas sin listo. El audio de B-roll externo va silenciado salvo que el brief lo pida. Ningún gancho corto se repite durante toda la pieza.

## Procedimiento
1. Generar dos previews con `ffmpeg.preview`: uno con ancho 360 px y sin audio, y otro con audio.
2. Revisar el gancho, el ritmo y el cierre en ambos.
3. Recorrer la lista de defectos y el checklist de las reglas 1 a 7.
4. Puntuar el parecido por tramo frente a la referencia.
5. Fijar `verdict` según las incidencias.

## Comprobación antes de entregar
- [ ] Gancho evaluado con su beneficio o pregunta por escrito.
- [ ] Lectura en silencio y con sonido anotada por separado.
- [ ] Cada tramo con una puntuación de parecido, sin duplicados.
- [ ] Cada cifra con su fuente o marcada.
- [ ] Ninguna métrica de audiencia en el informe.

## Rechazos
- Preview no generado: la lectura en móvil queda `UNVERIFIED`.
- Métrica de audiencia inventada: se elimina del informe y se anota como incidencia.
- Cifra sin fuente: incidencia `major` hasta que el brief la respalde.
