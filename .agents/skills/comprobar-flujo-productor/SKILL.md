---
name: comprobar-flujo-productor
description: Use when a Society change affects an approval, inventory fingerprint, retry, provider charge, or resumption of a production order.
---

# Comprobar el flujo del Productor

Abre el punto de entrada, su contrato Zod y la prueba más cercana. Traza el dato que cambia, la revisión que lo identifica, la decisión humana que depende de él y los pasos posteriores afectados.

Comprueba con un caso simulado el camino válido y el rechazo de una revisión caducada. Si el cambio toca envíos a un proveedor, comprueba también la reanudación después de una respuesta perdida y el registro de gasto. Selecciona solo los casos afectados por el diff.

En reels, parte de `test/web-reels.test.ts` para el comportamiento HTTP, de `test/reel-comanda-productor.test.ts` para la comanda y de los dobles existentes para las etapas. Lee `AGENTS.md` antes de usar un proveedor. Devuelve cada invariante con la prueba o fragmento que la verifica y lo que siga sin comprobar.
