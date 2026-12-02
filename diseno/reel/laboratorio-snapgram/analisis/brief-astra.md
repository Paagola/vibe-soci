### Task 2: Recreación programática — GPT‑6.2 Astra

**Files:** `recreacion/*.ts`, `recreacion/activos/**`, `recreacion/renders/**`, `recreacion/informe.md`, `recreacion/encargo-astra.md`.
**Interfaces:** consume catálogo y frames; genera cinco o más IDs explícitos con parámetros, previews MP4 y una composición completa 720×1280 a 30 fps/185 frames. Expone ejecución reproducible y manifiesto de procedencia.

- [ ] Guardar prompt exacto y entregar a GPT‑6.2 Astra después del catálogo.
- [ ] Escribir pruebas útiles antes de implementar contratos, límites de tiempo/parámetros y determinismo; verificar fallo real si se añade código reutilizable.
- [ ] Reconstruir ≥5 efectos observados con código, preservando composición y timing. Separar sujetos originales y máscaras de gráficos recreados. No reutilizar regiones originales que contengan el efecto que se pretende medir.
- [ ] Renderizar cada efecto y composición. Guardar procedencia, versiones, parámetros y comandos. Comprobar 185 frames, fps, tamaño y ≥5 efectos.
- [ ] Emitir informe con evidencia de pruebas y limitaciones. No integrar en producción ni hacer commits de archivos del usuario.

