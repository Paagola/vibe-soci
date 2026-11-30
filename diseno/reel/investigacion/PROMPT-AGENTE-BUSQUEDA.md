# Encargo de investigación para los reels de SOCIETY

## 1. Contexto

Investigas para El Pase, el estudio de SOCIETY que prepara reels de locales reales. Este encargo cubre una sola fase, la investigación documental. Trabaja en español e indica el término cinematográfico en inglés entre paréntesis en su primera aparición. Escribe en inglés los ejemplos de instrucciones para Nano Banana Pro y Magi 2, según la convención de dirección del repositorio.

### Flujo actual y paradas documentadas

1. El encargo parte del brief de un local real, sus fotos y, en el flujo documentado, una referencia de edición.
2. El documentalista respalda cada hecho del inventario con una fuente. La fotografía y los textos se cotejan con el inventario confirmado.
3. El análisis temporal usa cortes globales y por región, medidas y fotogramas para distinguir escena, sujeto y texto por tramo y banda.
4. El analista de referencias usa Hydrogen en primera instancia. El router asigna a Neon la síntesis de varias referencias.
5. Estrategia propone tres mecanismos distintos con gancho, prueba y escaleta. Neon es el director por defecto y recibe la elección de concepto en el enrutamiento ordinario.
6. Fotografía y arte traducen la escaleta a contratos de plano (`ShotContract`) con composición, continuidad, referencias por rol y criterios de rechazo.
7. La primera parada del diseño integral reúne concepto, inventario y gasto. Las aprobaciones se vinculan a la versión revisada.
8. Nano Banana Pro genera los fotogramas base mediante la API de Gemini. Se guardan originales y derivados normalizados.
9. El revisor visual coteja elementos, cantidades, anatomía, añadidos y texto. La aprobación humana de fotogramas precede a su animación.
10. Dirección de movimiento compila instrucciones Magi en inglés desde el contrato, con estado inicial, acción, trayectoria y estado final.
11. El generador implementado usa Magi 2 por HTTP, con modos de fotograma inicial (`image-to-video`) y referencias (`reference-to-video`).
12. La generación prevé aprobación del control de 4 s y del gasto de la tanda. El Productor controla autorización, cola e idempotencia.
13. Se inspeccionan los brutos y sus ventanas útiles. El análisis de salida contrasta la dirección del movimiento con la solicitada.
14. El montador construye primero el corte limpio con FFmpeg y registra en `TimelineManifest` los intervalos de origen y destino.
15. Los rótulos, máscaras y mezcla se montan por capas. La entrega usa Tesseract para el proyecto editable si está disponible y registra «sin editable» cuando falta.
16. Se prepara el máster vertical de 1080 × 1920 y una vista móvil. El control técnico mide zona segura, legibilidad y niveles de audio.
17. Dos críticos Hydrogen independientes examinan fidelidad y edición. Comparan máster y referencia por tramo y banda con hojas de fotogramas y evidencia medida.
18. El árbitro Neon convierte las incidencias en reparaciones de segmentos o capas. El criterio documentado exige al menos 8,5 en los ejes de ambos críticos y limita el bucle a tres rondas.
19. El diseño integral incluye revisión humana del máster y caducidad de aprobaciones según el alcance del cambio.
20. Generación, montaje y crítica tienen evidencia de construcción en las fases 6 a 8. La activación completa del flujo web y terminal de la fase 9 queda desconocida en los documentos consultados.

Fuentes internas del flujo: `diseno/reel/PROMPT-CONSTRUCCION-SISTEMA-REELS.md` (secciones 3 y 4, fases 4 a 9), `diseno/reel/construccion/00-estado.md` (generación, montaje y crítica) y `diseno/reel/ARQUITECTURA-AGENTICA.md` (contrato de plano, operación, edición y revisión). `diseno/reel/REGISTRO.md` y `prompt-video.md` dejan constancia de prácticas del piloto. La operación vigente se rige por `AGENTS.md`. `quehacer.txt` recoge como ideas pendientes crear reels sin referencia tras dos entregas aprobadas y conservar las preferencias del cliente sin convertir el montaje en tres bandas en plantilla fija.

### Hydrogen en el repositorio

- `src/dominio/reel/tarifasGemini.ts` vincula el perfil interno `hydrogen` con `gemini-4-hydrogen` y mantiene una tabla versionada para estimar costes. El identificador y los importes del código son datos internos pendientes de comprobación oficial.
- `src/adaptadores/gemini/crearModelRouterGemini.ts` conecta cada perfil con su adaptador Gemini. `src/aplicacion/reel/modelRouter.ts` elige Hydrogen para las tareas ordinarias y Neon para arbitraje, síntesis de referencias y elección de concepto. Movimiento y grafismo pueden empezar en Neon si la política lo prefiere y la tarea es crítica o la confianza anterior es inferior a 0,5. Hydrogen también puede ejercer de director económico. El router bloquea los datos reales de cliente sin facturación. Puede reintentar con la evidencia del fallo, escalar a Neon si la política y el presupuesto lo permiten y solicitar autorización para el escalado excepcional a Argon.
- La arquitectura asigna a Hydrogen análisis por muestras, estrategia y guion, dirección de fotografía y movimiento, propuestas de montaje, sonido y primera revisión. El estado de la fase 8 confirma las dos pasadas de crítica y documenta pruebas con proveedores simulados y mediciones sobre archivos reales. El modelado de tareas y la validación con esquemas Zod son contratos de la aplicación.
- **Desconocido:** si Google publica ese nombre e identificador para acceso público, qué modalidad y formatos de vídeo admite, si recibe clips completos o fotogramas, límites de duración y cantidad, resolución temporal, garantías de salida estructurada y tarifas, disponibilidad y condiciones vigentes. También se desconoce el rendimiento de Hydrogen real en las comprobaciones temporales que las pruebas del repositorio simulan.

### Vocabulario y pautas que ya existen

- **Cámara y encuadre.** `diseno/reel/ARQUITECTURA-AGENTICA.md`, «Cómo se escribe un plano que se puede rodar y juzgar», ya trata cenital (overhead), ras de mesa (table-level), tres cuartos (three-quarter angle), tamaño del plano, altura, eje, lado, foco, óptica como intención y aire para rótulos. `diseno/reel/construccion/00-estado.md` localiza la lectura existente de cámara, distancia, foco, luz, gesto y materiales en `src/dominio/referencia.ts:LecturaFotografica`.
- **Movimiento.** `diseno/reel/construccion/skills/video-shotcraft.md`, indexado en el README de esa carpeta, ya audita paso de picado a frontal (tilt reveal), acercamiento descendente (descending dolly push-in), órbita macro (macro orbit) y cambio de foco del plano protagonista (hero shot focus). También registra la panorámica de barrido (whip pan) como transición de edición y el acercamiento brusco (crash zoom) como transformación de posproducción. Son propuestas auditadas. Su eficacia con Magi 2 requiere verificación.
- **UGC y voz.** `diseno/reel/construccion/skills/README.md` registra el gancho de 0–3 s, variantes sobre un mismo bruto, inserciones (B-roll), corte por palabra, subtítulos que respetan la cara y pautas de voz. `diseno/reel/ARQUITECTURA-AGENTICA.md` ya trata la frase de apertura, mostrar el detalle cuando se lo nombra y ajustar subtítulos al corte definitivo. `prompt-video.md` contiene el mecanismo de receta exprés y el antecedente repetitivo de brindis seguido de platos.
- **Vertical.** `diseno/reel/construccion/00-estado.md` documenta el validador 9:16 con márgenes de 150 px arriba, 380 abajo y 120 a la derecha sobre 1080 × 1920. El antecedente de `prompt-video.md` propone 10 %, 20 % y 15 %, respectivamente. Conserva ambos con su procedencia y verifica las guías de plataforma de forma independiente.

Usa estas rutas como índice de partida. Para una entrada ya cubierta, remite a su ubicación y aporta evidencia nueva, una distinción operativa o una verificación adicional. Evita volver a redactar las definiciones y recetas que ya figuran allí.

### Fallos que la investigación debe ayudar a detectar

- En el piloto de cócteles se leyó una acción de guarnición como un zoom. El siguiente tramo era un nuevo decorado oscuro con vertido. El v3 usó un zoom sobre foto en el detalle y un arrastre invertido en el cierre. El análisis midió detalle casi estático y otra trayectoria de cierre. Investiga cómo distinguir un cambio de escala, un desplazamiento físico de cámara (dolly/tracking shot), una acción del sujeto y un recorte animado. El registro documenta la sustitución de la acción por zoom. Que el original contuviera un travelling concreto queda desconocido. `diseno/reel/REGISTRO.md` (27/11), `diseno/reel/ARQUITECTURA-AGENTICA.md` (lecciones del piloto) y `diseno/reel/construccion/00-estado.md` (fase 8).
- En la apertura, una copa quedó dentro, otra giró y otra permaneció quieta. La intención era salir por izquierda, derecha e izquierda, con cámara estable y pie sobre la barra. El indicador de rigidez aún no separa bien el giro documentado del Old Fashioned. Exige evidencia de contacto, orientación, trayectoria y salida completa. `diseno/reel/ARQUITECTURA-AGENTICA.md` (montaje por bandas) y `diseno/reel/construccion/00-estado.md` (resultados de fase 8).
- Hubo vídeo solo en la apertura de un primer pase y un rótulo apareció por delante de la copa cuando debía revelarse detrás. La revisión compara la referencia y el máster por tramo y banda, con inicio, mitad y final, y declara desviaciones, capas y ventanas de origen. Los techos de evidencia de la fase 8 frenan la aprobación cuando no hay vídeo equivalente o falta evidencia. `diseno/reel/ARQUITECTURA-AGENTICA.md` y `diseno/reel/construccion/00-estado.md`.
- En el selector de platos, un detector global de cortes detectó el negro de salida y omitió los cambios dentro de la zona de interés. El control Magi por API se aceptó y el trabajo largo terminó en fallo genérico de causa desconocida. Trata el control corto como evidencia de ese control y usa comprobaciones por región cuando el encuadre permanece fijo. `diseno/reel/ARQUITECTURA-AGENTICA.md` (selector) y `diseno/reel/REGISTRO.md` (26/11).

## 2. Misión

Reúne recursos fiables que puedan cambiar una instrucción o una decisión de revisión. Para cada recomendación clave, identifica qué decisión toma el Director de fotografía automático, qué instrucción, campo de `ShotContract` o criterio de montaje puede usar y qué evidencia debe exigir el crítico. Indica cuándo funciona, cuándo falla y qué observación invalidaría la regla. Usa ejemplos originales y breves que respeten la fidelidad al producto, a la carta, al espacio y a la luz confirmados.

## 3. Áreas de búsqueda, por prioridad

1. **Alta · Movimientos de cámara.** Acercamiento y alejamiento (push-in/pull-out), desplazamiento sobre carro (dolly), travelling (tracking shot), panorámica horizontal (pan), inclinación vertical (tilt), panorámica de barrido, órbita (orbit), cámara en mano (handheld), estabilizador (gimbal), grúa (crane), dron (drone), vista en primera persona (FPV), trasfoco (rack focus) y zoom compensado (dolly zoom). Busca indicios observables para separar posición de cámara, orientación, focal, foco y gesto del sujeto.
2. **Alta · Ángulos y planos.** Detalle y macro (insert shot/macro), cenital, picado (high angle), contrapicado (low angle), punto de vista (point of view, POV), tamaños de plano (shot sizes) y función narrativa. Relaciona cada elección con lo que permite leer del plato, el gesto y el local.
3. **Alta · Lentes y profundidad de campo (depth of field).** Traduce focal, distancia, perspectiva y zona nítida a resultados visibles que puedan describirse y comprobarse en un prompt. Identifica qué parámetros tienen respaldo documental y cuáles expresan intención.
4. **Alta · Composición vertical 9:16 y zonas seguras (safe zones).** Comprueba procedimientos para encuadrar sujeto, acción, texto e interfaz de cada plataforma. Diferencia las guías publicadas de los márgenes internos y revisa zonas ocupadas a lo largo del movimiento.
5. **Alta · Comida y bebida en movimiento.** Vapor, líquidos, vertidos, cortes de alimentos, emplatado e iluminación de producto. Busca señales de contacto, continuidad, textura y cambios físicos visibles.
6. **Alta · Vídeo de estilo generado por usuarios (user-generated content, UGC) para hostelería.** Formatos, gancho de 0–3 s, guion hablado, subtítulos y autenticidad. Identifica formas de sostener la afirmación con un plano o una fuente real del local.
7. **Media · Ritmo y montaje (editing).** Duración de plano, cortes, transiciones y retención. Distingue evidencia sobre audiencia de criterios editoriales comprobables antes de publicar.
8. **Media · Sonido.** Música, ambiente (ambience), efectos sonoros recreados (foley), voz y niveles. Documenta inteligibilidad, picos, sonoridad y escucha móvil con condiciones de verificación.
9. **Alta · Control de los modelos generativos.** Cómo describir cámara y encuadre en un fotograma de Nano Banana Pro y cámara y movimiento en Magi 2, distinguiendo modos de entrada. Busca errores típicos, señales de rechazo y verificaciones sobre fotogramas iniciales, intermedios y finales. Registra fidelidad, anatomía, texto y continuidad.
10. **Baja y opcional · UGC con avatar hablado (talking avatar).** HeyGen Avatar 6 Turbo como tema de recopilación documental. Comprueba identidad comercial, límites publicados, sincronía, derechos y criterios de revisión si hay fuentes. Mantén Magi 2 como único motor de vídeo del proyecto.

## 4. Foco Hydrogen

Consulta la documentación oficial de Google para verificar si el perfil y el identificador del código corresponden a un modelo publicado. Registra fecha, producto o API, estado de disponibilidad y versión. Verifica por separado comprensión de vídeo, entradas admitidas, formatos, fotogramas, duración, granularidad temporal y salida estructurada. Para esta última, identifica los esquemas y restricciones publicados y qué validación sigue correspondiendo a Zod. Conserva el alcance de cada fuente. Si la documentación se refiere a otro modelo, indica cuál.

Transforma los hallazgos en instrucciones para análisis y dirección, y en criterios para los críticos. Cada ejemplo debe indicar entrada, condición observable, salida esperada, intervalo o fotograma que sirve de evidencia y condición para marcar «sin verificar». Por ejemplo, un informe de movimiento puede pedir tiempo, banda, dirección observada, estado inicial, contacto, salida y referencias a muestras. Si existen límites o dudas sobre lectura temporal, plantea un procedimiento basado en fotogramas fechados y medidas del código, con la capacidad de lectura de imágenes igualmente sujeta a evidencia.

Marca como **hipótesis** cualquier capacidad o comportamiento sin publicación aplicable. El identificador interno, un contrato Zod y las pruebas simuladas acreditan decisiones del repositorio. Para atribuir una capacidad al servicio público, exige documentación oficial del modelo concreto.

## 5. Protocolo de búsqueda

1. Ejecuta al menos ocho consultas distintas por área investigada, con consultas en español y en inglés. Varía el objeto de búsqueda entre técnica, condiciones de aplicación, fallos y verificación. Registra las consultas por área, incluidas las que dieron resultados insuficientes.
2. Prioriza documentación oficial, seguida de manuales y escuelas reconocidos, análisis de plataformas y profesionales de trayectoria verificable. Usa foros solo como pistas para localizar fuentes comprobables.
3. Lee cada página antes de citarla. Registra autoría, fecha, alcance y licencia o derechos. Cuando falte un dato, usa `desconocido` con el motivo en notas.
4. Triangula cada recomendación clave con al menos dos fuentes independientes. Dos republicaciones de un mismo texto o análisis cuentan como una sola fuente. Vincula los IDs de las fichas y explica las condiciones que delimitan la observación.
5. Registra contradicciones con sus IDs, métodos y diferencias de contexto. Conserva las dudas abiertas si las fuentes no permiten resolverlas.
6. Atribuye precios y capacidades de modelos exclusivamente a fuentes oficiales e incluye la fecha de consulta. Identifica producto, versión, modalidad y unidades cuando se publiquen. Distingue el respaldo oficial de cualquier prueba de terceros o antecedente interno.

## 6. Ficha de recurso

Usa una línea de JSON por recurso, con estos campos. Conserva un ID estable y reutilízalo en todas las salidas.

| Campo | Contenido |
| --- | --- |
| `id` | Identificador único y estable. |
| `area` | Área principal de la lista priorizada. |
| `titulo` | Título de la página leída. |
| `url` | URL directa de la página. |
| `autor_o_entidad` | Persona u organización responsable. |
| `fecha_publicacion` | Fecha publicada o `desconocido`. |
| `fecha_consulta` | Fecha de lectura en formato AAAA-MM-DD. |
| `tipo_fuente` | Tipo según el orden de preferencia del protocolo. |
| `idioma` | Idioma de la fuente. |
| `licencia_o_derechos` | Licencia explícita o situación de derechos identificada. |
| `resumen_en_palabras_propias` | Síntesis original de hasta cinco líneas lógicas. |
| `conocimiento_accionable` | Decisión concreta, condiciones y límites. |
| `aplicable_a` | Rol, etapa, contrato o modelo pertinente. |
| `ejemplo_de_prompt_o_contrato` | Ejemplo original enlazado a una decisión verificable. |
| `como_se_verifica` | Evidencia necesaria y condición de aceptación o rechazo. |
| `nivel_de_confianza` | Nivel alto, medio o bajo y motivo explícito. |
| `contradice_a` | Lista de IDs de recursos en conflicto, vacía si no hay ninguno identificado. |
| `notas` | Alcance, incertidumbres, antecedentes internos o detalles de la contradicción. |

## 7. Reglas de derechos

Resume en palabras propias. Evita copiar párrafos, guiones o tablas. Limita la investigación a la lectura y a tus notas originales. No descargues ni redistribuyas vídeos, imágenes ni materiales de pago. Anota la licencia y los derechos de cada fuente. Redacta ejemplos propios sin imitar la identidad ni la marca de personas concretas.

## 8. Salidas

Guarda las cinco salidas junto a este prompt, bajo `diseno/reel/investigacion/`.

- `recursos.jsonl` con una ficha por línea, JSON válido e IDs únicos.
- `sintesis-por-area.md` con 5 a 10 reglas numeradas por área investigada. Cada regla incluye aplicación, verificación e IDs de respaldo. Declara cualquier déficit de reglas respaldadas en el informe de dudas.
- `glosario-camara.md` con término, definición, cómo pedirlo a Nano Banana Pro y a Magi 2, fallo típico y cómo comprobarlo. Indica cuándo en una imagen fija solo se puede preparar el encuadre o el estado de partida. Para el vocabulario interno ya cubierto, enlaza su ruta y añade solo el aprendizaje nuevo y su evidencia.
- `recetas-ugc-hosteleria.md` con al menos ocho formatos originales. Cada uno incluye gancho, estructura de 15 a 30 s con tiempos, planos, sonido y subtítulos, más los IDs de respaldo. Usa elementos del local como campos que deban confirmarse.
- `huecos-y-dudas.md` con consultas por área e idioma, contradicciones abiertas, hipótesis sobre Hydrogen, insuficiencia de evidencia, áreas bajo el umbral y su recuento. Si se omite el área opcional, indícalo aquí.

## 9. Límites y criterio de parada

Trabaja en esta fase documental con acceso de lectura al código. Escribe únicamente las cinco salidas. No uses APIs de pago, generación ni cotizaciones por API. Evita leer claves, archivos `.env` o credenciales. El MCP de Higgsfield está prohibido. El stack local es TypeScript, Node ≥ 24 y Zod, con puertos y adaptadores bajo `src/` y pruebas con `tsx --test`. Para propuestas de aplicación, reutiliza los módulos de referencia, luz, inventario, cotejo, prompt fiel, comprobación de salida, tipografía, marca, arte y Productor existentes. Mantén Magi 2 por API para vídeo y Nano Banana Pro vía Gemini para fotogramas base y fotos principales. La pauta para recursos gráficos secundarios independientes de posts y carruseles es Nano Banana 2 por defecto. No propongas comandos de shell libres generados por modelos.

En el hilo principal, las lecturas completas de archivos de código tienen un máximo de 150 líneas. Delega a subagentes de solo lectura cualquier lectura extensa necesaria, con devolución limitada a `ruta:símbolo` y un resumen de hasta 15 líneas. Antes de cerrar el trabajo en el repositorio, ejecuta `npm run typecheck` y `npm test`, como indica `AGENTS.md`.

Cierra la búsqueda cuando hayas cumplido las ocho consultas por área investigada y tengas al menos seis recursos de confianza alta o media en cada área alta y tres en cada área media o baja investigada, con las recomendaciones clave trianguladas. Si se agotan las vías documentales pertinentes y queda un déficit, registra en `huecos-y-dudas.md` cada área bajo umbral, las cifras, la evidencia pendiente y el motivo. Incluye el estado de la opción de avatar. Cuenta fuentes distintas y conserva el nivel de confianza real.
