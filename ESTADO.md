# Estado de Society

## Desarrollo

- **Base registrada:** `8f54a43` en `main` (integra [SOCI-50](https://pagola.atlassian.net/browse/SOCI-50): tarifas de Gemini 4 Carbon con sus dos vigencias). Antes de asignar código, comprueba la rama y el `HEAD`.
- **Equipo de desarrollo:** el [paquete v2](.openbot/society/Society-equipo-openbot-v2.zip) está preparado para importar siete perfiles y el canal **Society · Desarrollo v2**. Después de importar, Dirección debe aplicar el [catálogo de skills](.openbot/society/catalogo-skills-society.md). El primer encargo de producto comprobará el acceso a la carpeta del canal y las asignaciones entre proveedores.
- **Siguiente encargo de producto:** planificador de reels con análisis único de la referencia ([SOCI-49](https://pagola.atlassian.net/browse/SOCI-49), prioridad alta): sistema híbrido con FFmpeg para los cortes y vídeo nativo de Gemini a 4 fps. R2 ([SOCI-5](https://pagola.atlassian.net/browse/SOCI-5)) quedó integrado en `ded047b`. [Resumen de R2](https://app.notion.com/p/42d73c5e12f481f59181cb63370f38f2).
- **Base de verificación del 07/12/2026:** sobre `8f54a43` pasan `npm run typecheck` y `npm run web:typecheck`, y la suite simulada da 1.250/1.250 (`--test-concurrency=2`). Con más carga siguen fallos de FFprobe y de tiempo en la matriz de R2, que se siguen en [SOCI-51](https://pagola.atlassian.net/browse/SOCI-51). La prueba como usuario nuevo abrió [SOCI-54](https://pagola.atlassian.net/browse/SOCI-54) y [SOCI-55](https://pagola.atlassian.net/browse/SOCI-55). El fallo intermitente de FFprobe se corrigió en [SOCI-48](https://pagola.atlassian.net/browse/SOCI-48); la causa de los fallos espontáneos anteriores no está confirmada.

- **Cierre y seguimiento:** [quehacer.txt](quehacer.txt) enlaza las tareas vigentes. La consolidación de documentos locales y worktrees se cerró en [SOCI-8](https://pagola.atlassian.net/browse/SOCI-8). El laboratorio remoto sigue fuera de `main` y su integración selectiva se sigue en [SOCI-16](https://pagola.atlassian.net/browse/SOCI-16).
- **Dependencias de R6:** completar los tipos de reel ([SOCI-25](https://pagola.atlassian.net/browse/SOCI-25)) y el modo sin referencia ([SOCI-27](https://pagola.atlassian.net/browse/SOCI-27)). Avatar y voz quedan sujetos a la decisión sobre proveedores ([SOCI-26](https://pagola.atlassian.net/browse/SOCI-26)).

## Fuentes de trabajo

| Área | Documento de referencia |
| --- | --- |
| Reglas vigentes | [AGENTS.md](AGENTS.md) |
| Arranque y flujos existentes | [README.md](README.md) |
| Interfaz y evidencias visuales | [DESIGN.md](DESIGN.md) y [revisión visual](diseno/estudio-redesign/README.md) |
| Reels | [Estado de construcción](diseno/reel/construccion/00-estado.md) y [plan de reels originales](diseno/reel/reels-originales/README.md#fase-r0--cerrar-la-fase-9-pausada-y-enmendar-reglas) |
| Posts, carruseles y campañas | [Chat](diseno/CHAT.md), [Agencia de campañas](diseno/AGENCIA-DE-CAMPANAS.md) y [automatización](diseno/AUTOMATIZACION-Y-PRECIOS.md) |
| Equipo de desarrollo | [Guía de OpenBot](diseno/DESARROLLO-CON-OPENBOT.md) |

Al cerrar una fase, añade el resultado, el diff o commit, las pruebas y el siguiente paso al estado de esa fase. Actualiza aquí el enlace y la prioridad vigente.
