---
name: verificar-entrega-society
description: Use when accepting a Society change whose checks include simulated media, visual evidence, or known failures that need to be compared with the base commit.
---

# Verificar una entrega de Society

Fija el commit base y el resultado observable. Para una interfaz, usa los flujos simulados y documenta el estado observado, la ruta y el paso que lo produce. Para medios, reutiliza fixtures y dobles, y cita el fotograma, informe o salida del montaje que sea pertinente.

Ejecuta la comprobación enfocada durante la iteración y las verificaciones de cierre de `AGENTS.md` cuando corresponda al responsable de cerrar. Anota comando, recuento y evidencia. Ante una diferencia de PNG o un sondeo de vídeo fallido, compara con la misma máquina, versiones y fixture en la base. Deja por escrito si hubo fallos, cancelaciones o pruebas omitidas. El informe y el estado de la fase deben poder leerse junto al diff sin recuperar el hilo de chat.
