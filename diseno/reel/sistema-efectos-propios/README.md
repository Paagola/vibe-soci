# Diseño del sistema de efectos propios

Fase de diseño del 02/12/2026, posterior al laboratorio Snapgram. Define cómo pasar de un vídeo a sus efectos reconstruidos con Hydrogen 4 y cómo convertir lo aprendido en un lenguaje creativo propio diseñado por GPT‑6.2 Astra. No se ha implementado este circuito ni se han registrado herramientas nuevas en producción.

## Dos circuitos y un criterio distinto para cada uno

| Circuito | Responsable | Entrada | Salida | Criterio principal |
|---|---|---|---|---|
| Estudio y reconstrucción | Hydrogen 4 en todos los roles de modelo | Vídeo/audio originales y evidencia temporal | Inventario, recetas, capas, renders y límites por evento | Correspondencia demostrable con la referencia, sin copiar el efecto dentro de la capa. |
| Creación de lenguaje propio | GPT‑6.2 Astra para el diseño creativo | Funciones abstractas, objetivo editorial, identidad y recursos propios | Familias, gramática, variantes, criterios y presets | Función, identidad, coherencia, legibilidad y transformación estructural. |

```mermaid
flowchart LR
  V[Vídeo] --> H[Hydrogen 4: analizar y reconstruir]
  H --> E[Estudio privado y cobertura]
  E --> A[Función abstracta sin capas originales]
  A --> G[Astra: lenguaje y patrones propios]
  B[Brief e identidad del restaurante] --> G
  G --> R[Receta propia y recursos autorizados]
  R --> Q[Render y revisión creativa]
  Q --> P[Familia aprobada en catálogo propio]
```

La referencia se usa para comprender una función; el resultado creativo se diseña para un contenido y una marca. La biblioteca de estudio puede conservar réplicas contextualizadas. La biblioteca propia solo incorpora familias y recursos con su procedencia y revisión. Una puntuación de diferencia visual no certifica originalidad, y una baja similitud no compensa un efecto ilegible o ajeno al mensaje.

## Documentos y ejemplos

- [Proceso Hydrogen 4](01-proceso-hydrogen.md): ingesta, reloj, inventario, todas las instancias, recetas, herramientas, render, crítica, cobertura y exclusividad de modelo.
- [Sistema creativo diseñado por Astra](02-sistema-creativo-astra.md): familias, gramática, identidad, variación, revisión y promoción al catálogo.
- [Instrucción propuesta para Hydrogen](prompts/hydrogen-reconstruccion.md): comportamiento del agente en cada etapa, incluidas limitaciones y reparación.
- [Ejemplo del circuito Hydrogen](ejemplos/circuito-hydrogen.json): fixture documental con modelo, evento, decisión, receta y cobertura; herramientas/contratos propuestos, no ejecutables hoy.
- [Ejemplos de patrones propios](ejemplos/patrones-propios.json): propuesta de Astra basada en funciones de los seis efectos del laboratorio, con recursos ficticios y estado de publicación explícito.
- [Conclusiones del laboratorio anterior](../laboratorio-snapgram/revision/critica.md) y [medidas](../laboratorio-snapgram/revision/metricas-resumen.md): evidencia que motiva las decisiones de este diseño.

## Cómo se conectan

El circuito fiel mantiene geometría, fotogramas, texto, audio y activos de referencia dentro de su expediente de estudio. Exporta únicamente función, relación causal general, resumen de evidencia e incertidumbre. Ese contrato no incluye píxeles, recortes, marca, música ni keyframes suficientes para reproducir el estilo concreto. La trazabilidad no se elimina: queda en un mapa de procedencia accesible a la revisión. El generador creativo recibe permisos sobre los resúmenes y activos propios, sin poder resolver los IDs del estudio hacia originales o recetas de reproducción.

Astra recibe esa abstracción y un brief nuevo. Diseña familias por función narrativa, relaciones entre capas y reglas de transformación. Los tokens de cada restaurante concretan tono, materiales, tipografía, movimiento, ritmo y sonido. El renderer ejecuta una receta propia con recursos resueltos; ningún preset reutiliza por defecto el vídeo o las capas de estudio.

Astra ha participado realmente como autor de este diseño. La propuesta operativa evita consultarlo en cada render: familias y presets aprobados se seleccionan y ejecutan desde la biblioteca. Un nuevo encargo creativo puede recurrir a Astra para diseñar o revisar familias. Esa decisión queda fuera del circuito fiel y no autoriza que el router de Hydrogen escale a Astra u otro modelo. La futura conexión productiva de Astra no está implementada.

Una familia no se aprueba porque sea distinta de un único vídeo. Se compara con sus antecedentes y con otras familias de la biblioteca para detectar un conjunto reconocible de decisiones heredadas y una diversidad solo superficial. Si mantiene composición, secuencia y gesto distintivo con otro color o palabra, vuelve a diseño. La revisión de parecido es un criterio creativo documentado, no una garantía jurídica.

El objetivo de reconstrucción no gobierna la creación: el criterio «parecerse más al original» se desactiva al diseñar un patrón propio. Se evalúan intención, identidad, coherencia y lectura en el contexto de la pieza. Las medidas técnicas verifican que el renderer haga lo que expresa la receta y evitan defectos de render.

## Decisiones de arquitectura

1. Reutilizar puertos/adaptadores, catálogo, tipos de montaje, expediente, tipografía y herramientas ya existentes; ampliar sus contratos donde falten familias.
2. Fijar Hydrogen 4 en la frontera de todas las solicitudes del circuito fiel y verificar el modelo servido. Los fallos no autorizan un cambio silencioso a Neon/Argon.
3. Implementar un bucle de acciones JSON y resultados tipados sobre `RegistroDeHerramientas`. El cliente actual no ejecuta herramientas por recibir una descripción de ellas.
4. Compilar una DSL de capas/keyframes a renderers registrados. Los modelos no entregan shells, filtros arbitrarios ni plugins ejecutables que se incorporen automáticamente.
5. Si faltan primitivas, crear una solicitud de capacidad y mantener el evento pendiente hasta su implementación revisada. Poder describir todos los efectos no equivale a poder renderizarlos todos.
6. Archivar código/receta/tablas/versiones desde el primer ensayo; seleccionar la mejor versión por evento. El último render no es siempre el mejor.
7. Catálogo de estudio y biblioteca propia mantienen estados y usos diferentes; la promoción de una familia exige evidencia de funcionamiento y revisión creativa.

## Próxima fase de implementación propuesta

Este orden se ofrece para revisión; todavía no autoriza una modificación de producción ni representa fases ya completadas.

| Orden | Cambio | Evidencia para darlo por terminado |
|---|---|---|
| 1 | Política Hydrogen, contratos y dispatcher de herramientas reales | Una solicitud con error se repara usando el mismo modelo; herramientas ejecutadas y observaciones persistidas; rechazo de modelos no verificados. |
| 2 | Inventario temporal y sonoro completo respecto a referencias anotadas | Revisión de paneles/VFR/transitorios; eventos difíciles conservados en el denominador; estados parciales honestos. |
| 3 | DSL y ampliación de renderers por familias | Capas sin efectos horneados del original, máscaras correctas, muestra única, composición y crítica con reparación localizada. |
| 4 | Gramática creativa, tokens de identidad y selección de variantes | Ejemplos con materiales propios, diferencias de estructura/relato, consistencia de marca y evaluación móvil. |
| 5 | Catálogo de familias propias utilizable por los agentes | Familias versionadas, contratos y alternativas reales, procedencia de recursos y pilotos comparados entre varias piezas. |

Los seis prototipos Snapgram son un caso de prueba para estos contratos; no se trasladan automáticamente como lenguaje de marca. El resultado que se espera de una implementación futura es una demostración que identifique **cada evento del vídeo**, y otro render de alternativas propias que cumplan el brief sin reproducir su composición distintiva.

## Comprobaciones de esta fase

La revisión del repo identificó los huecos concretos del router y del bucle de herramientas. `npm run typecheck` pasa. `npm test` dio 1074 pruebas: 1055 aprobadas, 18 fallos previos y una omitida, sin fallos nuevos respecto al laboratorio. [Resultados y comparación](verificacion/resumen-tests.json), con logs completos en `verificacion/`.

Los JSON de ejemplo se comprueban sintácticamente y se revisa su coherencia, pero no se presentan como contratos Zod implementados ni como renders generados. No se modificaron código productivo, dependencias ni los archivos locales previos del usuario.
