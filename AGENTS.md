# Reglas permanentes del proyecto
- Stack: TypeScript; Node >=24; Zod; pruebas con `tsx --test`; arquitectura puertos/adaptadores bajo `src/`.
- Prohibido usar MCP de Higgsfield.
- Vídeo: exclusivamente Magi 2 API. Generación de fotos principales y fotogramas base de reels: Nano Banana Pro vía Gemini API. Para recursos gráficos secundarios independientes de la foto principal en posts y carruseles, usar un modelo más barato vía Gemini API, Nano Banana 2 por defecto.
- Prohibido inventar shells libres desde modelos.
- No duplicar módulos del estudio de posts: `src/dominio/referencia.ts`, `luzFotografica.ts`, `inventario.ts`, `cotejo.ts`, `promptFiel.ts`, `comprobacionSalida.ts`, `src/dominio/tipografia`, `src/dominio/marca`, `src/dominio/arte`, `src/aplicacion/productor`.
- Ahorro de tokens: no leer en el hilo principal archivos completos de código >150 líneas. Delegar lecturas extensas a subagentes solo de lectura; devolver solo `ruta:símbolo` y resumen de ≤15 líneas.
- Trabajar una sola fase por sesión.
- Antes de cerrar cualquier tarea, ejecutar `npm run typecheck` y `npm test`.

## Motion para reels
- Consultar `efectos.leerCatalogo` antes de diseñar una animación. Usar `efectos` para el montaje automático. Las fichas de `recetas` indican si hay transición nativa, primitiva TypeScript o adaptación editorial.
- En trabajos de referencia, anotar el plano, sujeto, gesto y fotogramas que justifican cada efecto. Revisar primero muestras reales y los empalmes en movimiento. Guardar revisión, límites, procedencia y resultado del MP4 codificado en el expediente del reel.
- Al incorporar un mecanismo nuevo, documentar su versión, parámetros, código, estado y prueba de reutilización en la [biblioteca de reels](recursos/reel/biblioteca-mesa/README.md).
