---
name: encargos-con-evidencia
description: Use when delegating or resuming a development task that could consume excess context or repeat work already verified.
---

# Encargos con evidencia

1. Identifica el resultado, la fase, el punto de entrada, el alcance de edición y una comprobación que demuestre el resultado. Si el encargo ya los trae, reutilízalos.
2. Empieza por el diff, los símbolos y la sección pertinente del estado de la fase. Pide a un agente ligero un mapa `ruta:símbolo` cuando falte localizar el cambio. Pasa al implementador el mapa, el contrato y el criterio de aceptación.
3. Usa el caso simulado o el fixture más pequeño que discrimine el problema. Conserva los logs extensos como artefactos locales. Comunica comando, resultado, incidencia y ruta del log.
4. Antes de cerrar, comprueba los resultados contra los criterios. Registra el último punto verificado, cualquier bloqueo y el siguiente paso en el documento de la fase. Conserva un enlace al diff o commit para evitar releer la conversación.

Una búsqueda de símbolos o un resumen de un log encaja en un agente ligero. Una decisión sobre contratos, gasto o reanudación pertenece al implementador o al revisor responsable, con la evidencia de la búsqueda.
