---
id: tablero-de-activos
rol: productor
version: 1.0.0
fuentes: [reel-editing-skills-reel-asset-board@e45a9fc]
---
# Tablero de activos

## Cuándo se usa
Fase de recopilación, antes de montar o de generar nada que use un activo. El Productor lleva la tabla de activos del encargo dentro del expediente. Salida: expediente actualizado y bitácora.

## Reglas
1. Cada activo tiene una procedencia de uno de estos cuatro tipos: `fuente_local` (archivo que aportó el local), `fotograma_nano` (imagen de Nano Banana Pro a partir de fotogramas de contacto o de activos aprobados), `bruto_magi` (vídeo de la API de Magi 2) o `rotulo` (texto componido por código). Sin tipo no entra en el tablero.
2. Cada activo registra la ruta del original, su SHA-256, la fuente (URL, petición a la API o identificador del rótulo), la fecha, las dimensiones o la duración, la licencia o el uso permitido y su estado.
3. Estados: `recomendado`, `alterno`, `aprobado`, `rechazado`, `bloqueado`. Solo `aprobado` puede aparecer en el timeline. Un activo recomendado no está aprobado: el tablero es una puerta, no decoración.
4. La aprobación la registra una persona, con fecha. El agente no aprueba nada.
5. Un activo sin procedencia completa, sin licencia verificada o con fuente ambigua, engañosa o con marca de agua queda `bloqueado`. Nunca se sustituye en silencio. Un relleno genérico se etiqueta como relleno y necesita su propia aprobación.
6. Invalidación descendente: si cambia un plato (su nombre, su receta o su referencia), se invalidan sus fotogramas `fotograma_nano`, sus brutos `bruto_magi` y las aprobaciones que dependen de ellos. Se marcan como obsoletos hasta regenerar y aprobar de nuevo.
7. La huella de `revisionDeEncargo` cubre comanda, artefactos, aprobaciones y timeline. Cualquier cambio en ellos cambia la huella, y una aprobación vale solo para la huella vigente.
8. Cada cambio de estado e invalidación se anota en la bitácora con su motivo.

## Procedimiento
1. Leer el expediente con `expediente.leer` y el tablero actual.
2. Listar los activos que exige cada beat del brief.
3. Comprobar procedencia y SHA-256 de cada original.
4. Asignar estado. Lo que requiere una persona se deja como pendiente de aprobación.
5. Aplicar la invalidación descendente a cada plato que haya cambiado.
6. Calcular la huella con `revisionDeEncargo`.
7. Guardar con `expediente.guardar` y anotar con `bitacora.registrar`.

## Comprobación antes de entregar
- [ ] Todo activo del timeline tiene tipo, procedencia completa y estado `aprobado`, con fecha y persona.
- [ ] Ningún activo `recomendado`, `alterno`, `rechazado` o `bloqueado` aparece en el timeline.
- [ ] Tras un cambio de plato no queda fotograma, bruto ni aprobación dependiente sin invalidar.
- [ ] La huella guardada es la de `revisionDeEncargo` del estado actual.

## Rechazos
- Activo sin procedencia o sin licencia verificada: `status: blocked` y una incidencia por activo.
- Fuente ambigua, engañosa, con marca de agua o de baja calidad: se para, se informa y no se sustituye.
- Aprobación sin persona o con huella anterior: se devuelve como `needs_correction`.
