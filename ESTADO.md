# Estado de Society

## Desarrollo

- **Base registrada:** `main` integra [SOCI-58](https://pagola.atlassian.net/browse/SOCI-58) (encargo por planos con conformidad entre pedido y plan, y estimación por planos; fundido y barrido se rechazan hasta que el montaje solape segmentos), [SOCI-57](https://pagola.atlassian.net/browse/SOCI-57) (rótulos sin anclar se sitúan sin solapes o se retiran, también desde la web), el adaptador de Happy Wan de [SOCI-53](https://pagola.atlassian.net/browse/SOCI-53) (tope acumulado de 4,50 USD y fase A), [SOCI-56](https://pagola.atlassian.net/browse/SOCI-56) (teclado, borrador del formulario, etiqueta «simulado» e interfaz del control de entrega), [SOCI-49](https://pagola.atlassian.net/browse/SOCI-49) (planificador con un único análisis de la referencia), [SOCI-54](https://pagola.atlassian.net/browse/SOCI-54) (alta y selector de locales con el mismo almacén) y [SOCI-55](https://pagola.atlassian.net/browse/SOCI-55) (el control de entrega mide el archivo y va antes de aprobar el máster). Antes de asignar código, comprueba la rama y el `HEAD`.
- **Equipo de desarrollo:** el [paquete v2](.openbot/society/Society-equipo-openbot-v2.zip) está preparado para importar siete perfiles y el canal **Society · Desarrollo v2**. Después de importar, Dirección debe aplicar el [catálogo de skills](.openbot/society/catalogo-skills-society.md). El primer encargo de producto comprobará el acceso a la carpeta del canal y las asignaciones entre proveedores.
- **Siguiente encargo de producto:** el piloto de reel de alta cocina con Happy Wan ([SOCI-53](https://pagola.atlassian.net/browse/SOCI-53), tope de 4,50 USD aprobado). Por decisión de Víctor (08/12) va primero un reel sencillo: la fase A, de 1 plano de 3 s, con un peor caso de 1,04 USD. El adaptador ya está en `main` y la fase A espera la aprobación por Víctor del guion (/Users/padre/OpenBot/Shared/SOCI-53-faseA/guion.md). El reel de alta cocina, la fase B, va después de la fase A; el encargo por planos que necesita ya está en `main` ([SOCI-58](https://pagola.atlassian.net/browse/SOCI-58)). Los matices pendientes se siguen en [SOCI-61](https://pagola.atlassian.net/browse/SOCI-61) y [SOCI-62](https://pagola.atlassian.net/browse/SOCI-62). El tope es de 4,50 USD para las dos fases juntas. Los datos de servidor que faltan para la web de reels se siguen en [SOCI-60](https://pagola.atlassian.net/browse/SOCI-60).
- **Entorno de agentes:** desde el 07/12, Backend, Frontend, Revisión, Implementación acotada e Ideas usan Claude. Su sandbox no escribe en `.git` ni abre puertos locales: Dirección hace los commits, las suites con servidor y los servidores simulados.
- **Base de verificación del 08/12/2026:** sobre la rama de SOCI-58 con `main` pasan `npm run typecheck` y `npm run web:typecheck`, y la suite simulada da 1.352/1.352 (`--test-concurrency=2`). Con más carga siguen fallos de FFprobe y de tiempo en la matriz de R2, que se siguen en [SOCI-51](https://pagola.atlassian.net/browse/SOCI-51). La prueba como usuario nuevo abrió [SOCI-54](https://pagola.atlassian.net/browse/SOCI-54) y [SOCI-55](https://pagola.atlassian.net/browse/SOCI-55). El fallo intermitente de FFprobe se corrigió en [SOCI-48](https://pagola.atlassian.net/browse/SOCI-48); la causa de los fallos espontáneos anteriores no está confirmada.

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
