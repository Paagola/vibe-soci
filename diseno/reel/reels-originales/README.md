# Prompt para Codex · Reels originales: inspirados, no copiados

**Para quién:** el agente de código (Codex) que continúa el sistema de reels de SOCIETY / El Pase en este repositorio.
**Fecha:** 30/11/2026. **Origen:** dos ideas de [quehacer.txt](../../../quehacer.txt) y la decisión del 30/11/2026 de pausar la Fase 9: el sistema construido hasta ahora premia copiar la referencia.
**Cómo usarlo:** lee el § 1 y las fuentes del § 2. Después ejecuta las fases del § 7 en orden, **una fase por sesión** (regla de `AGENTS.md`). Cada fase tiene su «Prompt de la fase» y su criterio de salida.

---

## 0. Índice

1. [Qué se pide (en una frase)](#1-qué-se-pide-en-una-frase)
2. [Fuentes que hay que leer antes de empezar](#2-fuentes-que-hay-que-leer-antes-de-empezar)
3. [Estado actual del sistema (Fases 0–9)](#3-estado-actual-del-sistema-fases-09)
4. [El problema: dónde está el sesgo de copia](#4-el-problema-dónde-está-el-sesgo-de-copia)
5. [Lo que hay que construir](#5-lo-que-hay-que-construir)
6. [Reglas que no cambian y reglas que cambian](#6-reglas-que-no-cambian-y-reglas-que-cambian)
7. [Fases de trabajo](#7-fases-de-trabajo)
8. [Qué no hacer](#8-qué-no-hacer)

---

## 1. Qué se pide (en una frase)

Convertir el estudio de reels en un sistema que **entiende por qué gusta un reel y crea una pieza propia** del plato y del local. Tiene dos modos de encargo, admite varios tipos de reel (solo comida, UGC con avatar y voz, etc.) y conserva la infraestructura ya construida: Productor, paradas humanas, gasto, tablero de activos y entrega.

Los dos modos de encargo:

- **Modo A · Desde la referencia.** El manager elige un reel que le gusta. El sistema identifica qué le gustó y lo traslada a un gancho, una puesta en escena y un montaje propios, con la aspiración de **superar** la referencia en acabado visual y creatividad.
- **Modo B · Sin referencia.** El manager dice «Quiero un reel de 20 segundos sobre este plato». El director propone gancho, escaleta y montaje a partir de las preferencias estéticas aprendidas del cliente y de los datos confirmados del local y del plato.

## 2. Fuentes que hay que leer antes de empezar

| Documento | Qué aporta |
|---|---|
| [`AGENTS.md`](../../../AGENTS.md) | Reglas permanentes: stack, APIs permitidas, no duplicar módulos de posts, una fase por sesión, `npm run typecheck` y `npm test` antes de cerrar. |
| [`PROMPT-CONSTRUCCION-SISTEMA-REELS.md`](../PROMPT-CONSTRUCCION-SISTEMA-REELS.md) | Documento maestro de las Fases 0–10: principios, política Neon/Hydrogen/Argon, § 2.1 «integrar lo que ya hace el estudio de posts». **Este prompt lo enmienda** en los puntos del § 6. |
| [`PROPUESTA-SISTEMA-AGENTICO-VIDEO-SOCIETY.md`](../PROPUESTA-SISTEMA-AGENTICO-VIDEO-SOCIETY.md) | Agentes, contratos, § 12 de pruebas (12.1 heredadas, 12.2 nuevas). |
| [`construccion/00-estado.md`](../construccion/00-estado.md) | Estado real por fase: piezas, rutas, decisiones y verificaciones. |
| [`construccion/skills/README.md`](../construccion/skills/README.md) e [`recursos/reel/skills/`](../../../recursos/reel/skills/) | Skills internas por rol (director, strategist, sound, talking_head_editor, críticos…). |
| [`piloto-cocteles/README.md`](../piloto-cocteles/README.md) | Piloto de cócteles y su montaje en tres bandas. Contiene la lista de errores de proceso. |
| [`catalogo_skills_herramientas_video_IA.md`](../catalogo_skills_herramientas_video_IA.md) | Herramientas y licencias. |
| `.superpowers/sdd/fase9-plan/` (`plan.md`, `progress.md`, `task-*-report.md`) | Plan, ledger y decisiones de la Fase 9 pausada. Son de trabajo, están ignorados por Git y pueden no existir en tu copia. |

## 3. Estado actual del sistema (Fases 0–9)

Las fases 0–8 y el Productor, la API y la entrega de la fase 9 están en `main`. El corte del laboratorio de `feat/reel-fase9` se revisa por separado en [SOCI-16](https://pagola.atlassian.net/browse/SOCI-16).

| Fase | Estado | Piezas clave |
|---|---|---|
| 0–3b | Hecha | Reconocimiento, contratos (`src/dominio/reel/contratos/`), `ProveedorDeModelos`, `ModelRouter` (`src/aplicacion/reel/modelRouter.ts`), registro de herramientas, skills internas auditadas. |
| 4 | Hecha | Analista por tramo y banda: `src/aplicacion/reel/analistaDeReferencias.ts`. Contiene `FichaReferencia` de posts (`src/dominio/referencia.ts`, con `mecanismos` y `porQueFunciona`). |
| 5 | Hecha | Dirección: `src/aplicacion/reel/directorCreativo.ts`, `escaletaDeDireccion.ts`, `planDeDireccion.ts`. |
| 6 | Hecha | Generación: Nano Banana Pro (API Gemini) y Magi 2 (API Higgsfield) en `productorGeneracion.ts` y `envioMagi.ts`. |
| 7 | Hecha | Montaje por capas: `montarReel.ts`, `MontadorFFmpeg`, rótulos RGBA y sonido. |
| 8 | Hecha | Crítica comparada y reparación: `criticosComparados.ts`, `arbitroDeReparacion.ts`, `src/dominio/reel/{criticaComparada,evidenciaComparada,validadorTecnico}.ts`. |
| 9 | **Parcial** | Tareas 1–7 revisadas en [R0](https://pagola.atlassian.net/browse/SOCI-2). Rutas `/api/reels` y eventos SSE disponibles (tarea 9). La CLI `npm run reel` (tarea 8) y la aceptación completa del § 12 (tarea 10) se siguen en R6. |

Lo que la Fase 9 deja hecho **sirve tal cual** en la nueva dirección:
- **Comanda del reel en el Productor de El Pase** (`src/aplicacion/productor/comandaReel.ts`, `etapasDeComandaReel.ts`, `estadoDeComandaReel.ts`, `piezasDeComandaReel.ts`):
  - 4 paradas humanas con huellas encadenadas y caducidad (`src/dominio/reel/comanda.ts`);
  - vía `web | terminal`;
  - cola única de peticiones al Productor y guardas de gasto.
- **Invalidación selectiva:**
  - un cambio de plato regenera solo sus planos;
  - un cambio de mezcla regenera solo el máster, sin llamadas a Nano ni a Magi.
- **Tablero de activos** (`src/dominio/reel/tableroDeActivos.ts`): procedencia, SHA-256, estados y bloqueo de lo no aprobado.
- **Paquete de entrega** (`src/aplicacion/reel/entregarReel.ts`, `src/dominio/reel/entrega.ts`):
  - QC completo de la skill `qc-de-entrega`;
  - gasto separado Gemini / Higgsfield;
  - capas del montaje copiadas con su SHA-256.
- **Dobles deterministas** en `src/adaptadores/simulado/reel/` y etapas simuladas (`etapasSimuladas.ts`) para probar sin gastar.

## 4. El problema: dónde está el sesgo de copia

El sistema actual mide cuánto se **parece** el reel a la referencia y castiga apartarse de ella:

1. **Pase de los críticos** (`src/dominio/reel/criticaComparada.ts: criterioDePase`, `UMBRAL = 8.5`): exige ≥ 8,5 en «Parecido con la referencia» por tramo y banda.
2. **Desviación no anotada = incidencia mayor** (`marcarDesviacionesNoAnotadas`). Cualquier cambio respecto al original es un defecto hasta que alguien lo justifique.
3. **Techos de evidencia** (`src/dominio/reel/evidenciaComparada.ts: techosDeEvidencia`). Obligan a reproducir trayectoria, salida de cuadro, luz y tipografía medida, con un error de ancho ≤ 3 %.
4. **Análisis orientado a replicar.** Mide para reproducir (posición, versal, fuente exacta) más que para explicar por qué funciona.
5. **Documento maestro, § 2 punto 6.** Reglas como «no se mueve lo ya medido» y «toda desviación del original se anota» empujan en la misma dirección.
6. **Parada 4.** Muestra el parecido como criterio de aprobado. **Parada 1** no recoge qué le gustó al manager.

## 5. Lo que hay que construir

### 5.1 Lectura de por qué gusta (Modo A)

- Nuevo contrato `LecturaDeReferencia` que **contiene** las `FichaReferencia` existentes y añade:
  - qué le gustó al manager, con sus palabras y con evidencia en tiempos;
  - mecanismos: gancho, revelado, ritmo, contraste, emoción;
  - recursos de pieza (p. ej. el montaje en tres bandas);
  - rasgos que el manager **elige conservar**;
  - lo que se descarta.
- La parada 1 se amplía. El manager confirma o corrige esa lectura antes de los conceptos: «¿es esto lo que te gustó?».
- Los conceptos del director parten de los mecanismos, no del plano a plano. Cada concepto declara qué conserva, qué cambia y por qué el cambio mejora la pieza.

### 5.2 Perfil estético del cliente y biblioteca de recursos (Modo B)

- **Línea estética del local** (constantes): luz, color, tipografía, voz.
  - Amplía `PerfilDeMarca` (`src/dominio/marca/perfil.ts`, versión nueva del esquema). No dupliques.
- **Recursos de pieza** (variables y opcionales): biblioteca `RecursoDeReel` con id, descripción, cuándo ayuda a contar la idea, reel de origen y veces usado.
  - Ejemplo: «montaje en tres bandas» del piloto de cócteles.
  - El director lo elige solo si ayuda a contar la idea, y varía estructura, planos y ritmo entre reels. Guarda el historial para no repetir la misma fórmula.
- **Activación:** el Modo B no se habilita para un cliente hasta que existan **dos reels aprobados** (parada 4 vigente y entrega hecha). De ellos se extraen las preferencias, con evidencia y con revisión humana en una parada propia.
- El encargo Modo B: «reel de N segundos sobre este plato» + perfil del cliente + datos confirmados del local y del plato (inventario confirmado, cotejo y `promptFiel` del estudio de posts).

### 5.3 Revisión: superar, no calcar

Sustituye el eje «Parecido con la referencia» por tres medidas:
- **Fidelidad a lo elegido.** El parecido se mide solo en los rasgos que el manager eligió conservar. Se reutilizan las métricas de la Fase 8 sobre esos rasgos.
- **Valor de los cambios deliberados.** Cada cambio respecto a la referencia se valora por lo que aporta a la idea, la fotografía o la edición. Una desviación ya no es incidencia por defecto; lo es solo si empeora la pieza o contradice lo elegido.
- **Límite anti-plagio.** Un parecido demasiado alto fuera de los rasgos elegidos (mismo plano a plano, mismo texto, misma trayectoria) es una incidencia mayor.

Además:
- **Comparación lado a lado** referencia ↔ nuestro reel, con mejoras concretas y localizadas: en la idea, en la fotografía, en la edición.
- **Se mantienen** sin cambios el validador técnico, el QC de entrega, la legibilidad, la zona segura y el bucle de reparación localizada (máximo 3 rondas).
- **En Modo B** no hay referencia. Los críticos puntúan oficio, claridad del gancho, coherencia con la línea estética y variedad respecto a los reels anteriores del cliente.

### 5.4 Tipos de reel

Hay muchos tipos de reel y cada uno cambia los planos, los agentes y las herramientas. Añade un `TipoDeReel` al encargo y a la dirección, como mínimo con:

| Tipo | Rasgos | Generación principal |
|---|---|---|
| Solo comida (producto) | Plato protagonista, texturas, vertidos, revelados; sin personas o solo manos. | Nano Banana Pro + Magi 2 |
| UGC / testimonio | Persona que habla a cámara, tono cercano, subtítulos por palabra. | Avatar HeyGen + voz ElevenLabs, con planos de producto Magi |
| Detrás de la barra / proceso | Elaboración, gestos, equipo. | Magi 2 (con manos y anatomía revisadas) |
| Ambiente / local | Espacio, luz, ocasión de consumo. | Nano + Magi |
| Oferta / anuncio | Precio, fecha o promoción con rótulos dominantes. | Composición + planos de producto |

El tipo determina:
- la plantilla de escaleta;
- los roles activos (`talking_head_editor`, `sound`…);
- las skills (`corte-por-palabra`, `voz-y-subtitulos` ya existen en `recursos/reel/skills/`);
- las herramientas permitidas (`allowedTools`);
- las críticas que aplican.

`tipoDeMaterial` ya existe en la dirección y el registro de herramientas: extiéndelo, no lo dupliques.

### 5.5 Avatar 6 de HeyGen y voces de ElevenLabs

- **Puertos nuevos** con sus dobles deterministas, como en las Fases 6–7:
  - `GeneradorDeAvatar` (HeyGen, avatar a partir de un guion y una voz);
  - `SintetizadorDeVoz` (ElevenLabs, voz en off y voz del avatar).
- **Adaptadores solo por API HTTP**, con claves en `.env`, como Gemini y Higgsfield:
  - estimar, enviar con idempotencia, consultar, descargar y conciliar, igual que `envioMagi.ts`;
  - persistir el ID remoto antes de consultar;
  - registrar el gasto en el expediente.
- **Gasto por proveedor:** `RegistroDeGastoReel` gana **HeyGen** y **ElevenLabs** como proveedores separados de Gemini e Higgsfield.
- **Paradas, gasto y tablero:**
  - el guion hablado y la voz elegida se aprueban en la parada 1;
  - el clip de avatar y la locución se aprueban como activos del tablero, con procedencias nuevas `avatar_heygen` y `voz_elevenlabs`;
  - la parada 3 incluye el control del clip de avatar si hay gasto de vídeo.
- **Verificar antes de fijar nada:**
  - IDs de modelo, endpoints, límites, precios y licencias de uso comercial en la documentación oficial de HeyGen («Avatar 6») y ElevenLabs;
  - consentimiento y derechos de imagen y voz de cualquier persona o voz clonada.
  Anota lo verificado, con fecha, en `construccion/00-estado.md`.
- **Sonido:**
  - la voz pasa por la mezcla existente (−14 a −16 LUFS, ≤ −1 dBTP);
  - los subtítulos por palabra usan la skill `voz-y-subtitulos`;
  - la detección de silencios se reutiliza.

## 6. Reglas que no cambian y reglas que cambian

**No cambian:**
- Los modelos proponen y el código ejecuta. Solo el Productor gasta, aprueba y avanza la comanda.
- Generación solo por API, nunca MCP. Prohibido el MCP de Higgsfield.
- Fotogramas base de reels con Nano Banana Pro por la API de Gemini. Movimiento de producto con Magi 2.
- No duplicar módulos del estudio de posts (lista en `AGENTS.md`).
- Inventario confirmado, cotejo y `promptFiel`: ningún reel inventa platos, ingredientes ni reclamos.
- Paradas humanas con huella y caducidad; invalidación selectiva; tablero; QC; gasto por proveedor.
- Ninguna prueba llama a APIs de pago. Todo con dobles.

**Cambian** (enmiendas al documento maestro; aplícalas en la Fase R0):
- `AGENTS.md` dice «Vídeo: exclusivamente Magi 2 API». Con HeyGen pasa a ser:
  - Magi 2 para vídeo de producto y escena;
  - HeyGen solo para avatar que habla;
  - ElevenLabs solo para voz.
  La decisión de ampliar proveedores se tramita en [SOCI-26](https://pagola.atlassian.net/browse/SOCI-26) y requiere confirmación del usuario antes de editar `AGENTS.md`.
- § 2 punto 6 del documento maestro: «Toda desviación del original se anota» pasa a ser «Todo cambio deliberado declara qué aporta; el parecido literal fuera de lo elegido es un límite». Lo de «no se mueve lo ya medido» se aplica a los rasgos elegidos para conservar, no a toda la referencia.
- Criterio de salida de la Fase 8: ya no basta con que el v2 de cócteles suspenda por parecerse poco. Ver la Fase R2.

## 7. Fases de trabajo

Una fase por sesión. Cada una termina con `npm run typecheck` y `npm test` en verde. Al cerrar cada fase, añade su sección a `construccion/00-estado.md`.

### Fase R0 · Cerrar la Fase 9 pausada y enmendar reglas

> Termina la re-revisión de la tarea 7 de la Fase 9 (ronda de arreglos `db4dfea`) y corrige lo que salga. Verifica las rutas web ya implementadas en simulado. La CLI y la aceptación completa corresponden a R6. Redacta las enmiendas del § 6 en el documento maestro y registra la decisión sobre `AGENTS.md`. Fusiona `feat/reel-fase9` solo si el usuario lo aprueba.

**Criterio:** tareas 1–7 revisadas y commiteadas; enmiendas escritas; decisión del usuario sobre `AGENTS.md` anotada.

### Fase R1 · Lectura de por qué gusta (Modo A)

> Implementa `LecturaDeReferencia` (§ 5.1) sobre el analista de la Fase 4, sin duplicar `FichaReferencia`. Amplía la parada 1 de la comanda con la confirmación de la lectura, de forma que caduque con su huella como las demás. Haz que los conceptos declaren qué conservan, qué cambian y por qué.

**Criterio:**
- Con el pin de cócteles, la lectura nombra al menos el revelado por capas, las tres bandas y el ritmo de tres tramos, con evidencia en tiempos.
- El manager puede marcar qué conservar.
- Un cambio en la lectura caduca la parada 1 y sus descendientes.

### Fase R2 · Críticos que valoran, no que calcan

> Sustituye el criterio de pase y los techos de réplica por los tres ejes del § 5.3, reutilizando las métricas de la Fase 8 solo sobre los rasgos elegidos. Añade el límite anti-plagio y el informe de mejoras concretas. La parada 4 muestra los rasgos conservados, los cambios con su valor y el resultado del límite.

**Criterio:**
- Un reel calcado plano a plano de la referencia **suspende** por el límite anti-plagio.
- Un reel que conserva los rasgos elegidos y cambia el resto con mejoras declaradas **aprueba**.
- El v2 de cócteles sigue suspendiendo por calidad y legibilidad, no por parecerse poco.

### Fase R3 · Tipos de reel

> Añade `TipoDeReel` (§ 5.4) al encargo, a la dirección (plantillas de escaleta), a los roles y skills activos y al registro de herramientas, extendiendo `tipoDeMaterial`.

**Criterio:** cada tipo produce una escaleta distinta y válida en modo simulado. Las herramientas no permitidas para un tipo no existen para sus agentes.

### Fase R4 · HeyGen Avatar 6 y ElevenLabs

> Verifica la documentación oficial y anótala. Crea los puertos, adaptadores HTTP y dobles del § 5.5. Intégralos en la comanda (paradas, tablero, gasto por proveedor y mezcla) para el tipo UGC.

**Criterio:**
- En modo simulado, un reel UGC recorre las 4 paradas.
- La entrega incluye la locución y el clip de avatar con procedencia y SHA-256.
- El gasto aparece separado en HeyGen y ElevenLabs.
- Ninguna prueba llama a esas APIs.

### Fase R5 · Perfil estético y Modo B (sin referencia)

> Implementa el perfil estético del cliente, la biblioteca de recursos de pieza y la activación tras dos reels aprobados (§ 5.2). Añade el encargo «reel de N segundos sobre este plato».

**Criterio:**
- Sin dos reels aprobados, el Modo B se rechaza con motivo.
- Con ellos, el director propone gancho, escaleta y montaje coherentes con la línea estética.
- Dos encargos seguidos no repiten la misma estructura.

### Fase R6 · Terminar la Fase 9 sobre la nueva dirección

> Implementa las tareas 8–10 pendientes de `.superpowers/sdd/fase9-plan/plan.md` (o, si no está, de la Fase 9 del documento maestro):
> - la CLI `npm run reel -- <comanda.json>`;
> - las rutas web `/api/reels/...` con SSE, siguiendo el patrón de `src/web/rutas/encargos.ts` y `chat.ts`;
> - las pruebas E2E de § 12.1 y § 12.2.
> Deben cubrir los dos modos, los tipos de reel, la decisión `confirmar_inventario` y la confirmación de la lectura en la parada 1.

**Criterio:**
- Flujo completo por terminal y por web en modo simulado, en ambos modos.
- Pasan las pruebas heredadas y las nuevas.

## 8. Qué no hacer

- No usar el parecido con la referencia como objetivo. Solo es un límite y una medida sobre los rasgos elegidos.
- No copiar plano a plano, ni textos, ni trayectorias de la referencia, aunque «quede bien».
- No activar el Modo B sin los dos reels aprobados.
- No meter los recursos de una pieza concreta (como las tres bandas) en la línea estética fija del local.
- No usar el MCP de Higgsfield ni ningún MCP para generar. HeyGen y ElevenLabs solo por API.
- No usar una cara ni una voz real sin consentimiento registrado.
- No duplicar módulos del estudio de posts. No reabrir lo que la Fase 9 ya resolvió (paradas, huellas, invalidación, tablero, entrega) salvo para extenderlo.
- No ejecutar llamadas de pago en pruebas.
