# Crear un reel real para un local

El estudio usa la guía 3D del local que elijas y envía a Happy Wan únicamente sus tres fotogramas y las restricciones que apruebes. El resultado se entrega en el mismo chat.

1. Arranca `npm run estudio` con Happy Wan configurado y la conciliación de la cuenta en el equipo que ejecuta el estudio. Da de alta el local real desde **Herramientas → Local → Dar de alta un local**.
2. Abre **Crear → Nuevo reel**. El estudio abre un chat nuevo con **Usar piloto Happy Wan** seleccionado en modo real. Elige el local registrado y adjunta un MP4 propio o un enlace HTTPS directo autorizado. Escribe la idea y carga tres PNG 9:16 de tu escena 3D, en orden de inicio, desarrollo y cierre. Admite hasta 3 MiB por PNG. Añade cámara y movimiento, posición, continuidad y objetos. Confirma los permisos y pulsa **Enviar referencia**.
3. Revisa los tres fotogramas que muestra el chat y pulsa **Aprobar idea**. Comprueba el importe mostrado y pulsa **Autorizar vídeo** cuando quieras enviarlo a Happy Wan. Si cambias de local, idea o plano, abre otro chat con la guía del nuevo reel.

La ruta acepta fotogramas renderizados de un modelo propio. La reconstrucción automática del establecimiento desde fotos y la dirección de cámaras sobre un modelo arbitrario se siguen en SOCI-80. El estudio conserva la guía con el local y la conversación originales, vuelve a comprobar sus huellas al autorizar y guarda el MP4 de inspiración localmente. El piloto se habilita en el servidor al arrancar. Si el chat muestra «Happy Wan no está disponible», «Consultar estado» indica qué falta. Tras corregirlo, reinicia con `npm run estudio`. El primer envío real requiere una cuenta conciliada con saldo y confirmación del importe en el chat.

[Laboratorio 3D local](laboratorio/README.md) · [SOCI-34](https://pagola.atlassian.net/browse/SOCI-34) · [SOCI-80](https://pagola.atlassian.net/browse/SOCI-80)
