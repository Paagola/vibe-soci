# vertical-shorts
**Procedencia:** repo https://github.com/iamaanahmad/agents-video-editing-skills, commit 981466bde5d5044d08cb5af391770bfd16f9c4e4 (981466b, 2026-11-23), ruta `skills/vertical-shorts/`. Archivos leídos: `skills/vertical-shorts/SKILL.md` (75 líneas; sin referencias, ejemplos ni scripts propios). Contexto leído: `LICENSE`, `NOTICE.md`. Carpeta local: `vendor/skills/agents-video-editing-skills@981466b/`. Licencia: MIT (`LICENSE`, SPDX `MIT`); NOTICE.md indica origen en claude-code-video-toolkit (MIT, Digital Samba, 2024). sha256 de SKILL.md: `88ae5c254915dcc22c5d341d7b08e64046ea2f25f7ff6d2ab0ebfc0a58168996`. Fecha de revisión 27/11/2026. Revisado por: subagente Haiku (investigación, pendiente de revisión).

**Agente(s) destino, fase y contrato:** Estratega/guionista (estructura gancho–desarrollo–cierre); Director de foto y arte (safe zones y posición de texto en `ShotContract`); Crítico editorial/social (lectura en móvil). Fase: guion y plan (safe zones y estructura) y crítica editorial. Contrato: `SafeZones` como parámetros C (px y %) y `EstructuraReel` con hook de 0–3 s y cierre.

## 1. Qué decisión o tarea de nuestro flujo mejora
Decide la estructura del reel vertical (gancho, desarrollo, cierre), dónde van el texto y las caras para no quedar tapados por la interfaz de la app, y el criterio de lectura en móvil. Esto es lo que el crítico editorial comprueba.

## 2. Qué contiene de valor
- `§ Safe zones`: «Top: about 150 px clear. Bottom: about 380 px clear (caption, username, buttons). Right edge: about 120 px clear (like/share column). Place captions at roughly 55 to 70 percent of the frame height.» Y: «treat these as conservative defaults».
- `§ Hook and structure`: «**0 to 3 s:** the hook ... No intro, no greeting, no logo.»; «**3 to 40 s:** one idea, with a visual change every 2 to 4 seconds»; «**Last 3 s:** payoff or loop back to the opening».
- `§ Captions`: «Large (about 70 to 90 px at 1080 wide), bold, high contrast, 2 to 4 words at a time. Highlight the spoken word.»
- `§ Reframe`: criterio por contenido: «Talking head: crop to the face»; «Screen recording: blur-fill, or zoom»; «Two speakers: stack them vertically».
- `§ Checks`: «Audible with sound on, understandable with it off»; «File under the platform size limit».

## 3. Qué choca con nuestro sistema
- **Canvas y fps:** la skill fija 1080×1920 y **30 fps**. Nuestro reel es 1080×1920 y **25 fps**. Hay que parametrizar el fps; no se copia el 30.
- **Duración:** «3 to 40 s» y «Choose 20 to 60 seconds» no encajan con 12–15 s. Se usa solo la regla de cambio visual cada 2–4 s.
- **Recortar vídeo largo y lotes (`clips.json`):** no es nuestro flujo (generamos desde plano, no recortamos largos). Se descarta.
- **Reencuadre con `crop=`/`overlay`:** comandos ffmpeg escritos a mano, incluido el stack de dos personas. Shell libre si el modelo los escribe; se convierten en funciones C/F.
- **Platform export:** referencia a `platform-export` y `ffmpeg-essentials` de la misma repo. Esa parte la gestiona el Productor (`platform-export` es de otra subagente de investigación).
- **Safe zones:** valores de Instagram/TikTok «change per app»; la skill lo dice. Son valores propios de la plataforma, no de la marca. Hay que fijarlos en código y revisar la versión de la app antes de usarlos.
- **Licencia:** MIT, compatible.
- **Gasto:** ninguno.

## 4. Qué se incorpora y cómo
Safe zones 9:16 (1080×1920), valores de la skill, convertidos a píxeles y porcentaje:

| Zona | Píxeles | Porcentaje |
|---|---|---|
| Superior libre | 150 px | 7,8 % de 1920 |
| Inferior libre | 380 px | 19,8 % de 1920 |
| Derecha libre | 120 px | 11,1 % de 1080 |
| Franja de texto/subtítulos | 55–70 % de la altura: 1056–1344 px (y centro en 1200 px aprox.) | 55–70 % |
| Tamaño de letra de subtítulos | 70–90 px | — |

- Parámetro C `SafeZones` en el `CatalogoDeEfectos`/config de marca; el compositor no coloca texto fuera de estas zonas; test que lo comprueba.
- Estructura: gancho de 0–3 s (pregunta, afirmación o resultado primero; sin logo ni saludo), cambio visual cada 2–4 s y cierre de 3 s con cierre o bucle.
- Reencuadre: criterio de la skill (cara, región activa), ejecutado por función C con coordenadas validadas.
- Lectura en móvil: sin sonido comprensible (criterio del crítico editorial).

## 5. Qué se descarta y por qué
- Cortes de vídeo largo a shorts y `clips.json`: no aplica al flujo.
- Blur-fill de pantalla: no hay grabaciones de pantalla en el reel.
- Stack de dos personas: solo si la ruta de talking-head lo pide; por ahora se descarta.
- 30 fps: sustituido por 25 fps del reel.
- Comandos ffmpeg de reencuadre: shell libre.

## 6. Cómo se comprobará que aporta
Fixture: piloto de cócteles (texto y caras en el máster) y Torre de Vega. Métricas: (a) ningún texto ni cara dentro de las zonas excluidas en los fotogramas del máster (test de cajas); (b) el texto de subtítulos cae entre 1056 y 1344 px; (c) el crítico editorial marca «tapado por la interfaz» en 0 fotogramas; (d) el gancho tiene contenido en 0–3 s según el guion. Medición: pendiente.

**Decisión provisional:** parcial — incorporar safe zones (px y %) y estructura de gancho; descartar recorte de vídeo largo, lotes y el 30 fps.

## Verificación 28/11/2026
- Leídos completos (copia `vendor/skills/agents-video-editing-skills@981466b/`): `skills/vertical-shorts/SKILL.md` (75 líneas), `LICENSE` (MIT), `NOTICE.md` (origen en claude-code-video-toolkit, MIT, Digital Samba 2024).
- Citas: 16 verificadas con `grep -n -F` (`skills/vertical-shorts/SKILL.md:8, :28, :30, :40 a :43, :45, :50, :57, :58, :63, :64, :69, :74`). 0 corregidas, 0 retiradas.
- Discrepancia detectada: la ficha de video-agent-skill-reel-editor propone 220 px arriba (`references/design.md:16`). Se mantienen los valores de esta ficha (150 / 380 / 120 px) y el código fijará `SafeZones` por app.
- Decisión: sin cambio (parcial).
