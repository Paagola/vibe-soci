# Estado de Society

## Desarrollo

- **Base registrada:** `c44c84f` en `main` local. `origin/main` está en `2706654`. Antes de asignar código, comprueba la rama y el `HEAD`.
- **Equipo de desarrollo:** el [paquete v2](.openbot/society/Society-equipo-openbot-v2.zip) está preparado para importar siete perfiles y el canal **Society · Desarrollo v2**. Después de importar, Dirección debe aplicar el [catálogo de skills](.openbot/society/catalogo-skills-society.md). El primer encargo de producto comprobará el acceso a la carpeta del canal y las asignaciones entre proveedores.
- **Siguiente encargo de producto:** R1, elegir qué conservar de la referencia de un reel ([SOCI-4](https://pagola.atlassian.net/browse/SOCI-4)). El cierre de R0 ([SOCI-2](https://pagola.atlassian.net/browse/SOCI-2)) quedó integrado en `main` local. [Registro de R0](https://app.notion.com/p/42b73c5e12f4816282b9fbbaae07d040?pvs=204).
- **Base de verificación del 03/12/2026:** `npm run typecheck` pasó sobre `2706654`. La suite simulada dio 1.146 pruebas aprobadas, cuatro discrepancias históricas de PNG en `forma-letra.test.ts` y una omitida, sin cancelaciones. El diagnóstico de la suite está en [SOCI-9](https://pagola.atlassian.net/browse/SOCI-9).

- **Cierre y seguimiento:** [quehacer.txt](quehacer.txt) enlaza las tareas vigentes. La consolidación de documentos locales y worktrees queda en [SOCI-8](https://pagola.atlassian.net/browse/SOCI-8). El laboratorio remoto sigue fuera de `main` y su integración selectiva se sigue en [SOCI-16](https://pagola.atlassian.net/browse/SOCI-16).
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
