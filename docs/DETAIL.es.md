# DSH-Codex Connect — 0.3.0

Autor: shuoli-roy · Repositorio: https://github.com/shuoli-roy/dsh-codex-connect · Licencia: Apache-2.0

DSH-Codex Connect es un complemento local mantenido de forma independiente que proporciona la conexión de modelos OpenAI Codex mediante ChatGPT OAuth, con un modo opcional de OpenAI API. Es una rama modificada, no un componente oficial de DSH ni de OpenAI. El nombre visible es **DSH-Codex Connect**; el nombre del paquete es `dsh-codex-connect`.

## Instalación

1. Abre **Plugins → Add plugin** en la barra lateral izquierda.
2. Recomendado: añade la dirección Git fijada a un commit completo de 40 caracteres:
   `git+https://github.com/shuoli-roy/dsh-codex-connect.git#<commit completo de 40 caracteres>`
   Las páginas de versiones del repositorio incluyen la dirección con el SHA completo real.
3. También puedes descargar el `.tgz` desde **Releases** e instalarlo por la misma entrada. Las copias de Git permiten actualizar con un clic desde la página del complemento; las copias `.tgz` y de Release deben actualizarse manualmente.

Antes de quitar el paquete antiguo `dsh-codex-connect-roy` (0.2.1-roy.21), termina las solicitudes y tareas activas y haz una copia de seguridad de tu perfil de DSH. No habilites a la vez el paquete antiguo y el nuevo: ambos registran el proveedor `openai-codex`. Los datos de inicio de sesión y las claves API existentes se conservan en sus registros de credenciales; por compatibilidad con datos anteriores, la clave persistente de credenciales puede seguir usando el prefijo `dsh-codex-connect-roy/...`. La configuración existente no se pierde automáticamente, pero no debe considerarse una migración con un clic garantizada: las sobrescrituras del perfil que citen el antiguo nombre de módulo pueden necesitar adaptación. Esta versión no reescribe ni elimina los datos de inicio de sesión antiguos.

## Ajustes y conexión

Abre **Plugins → DSH-Codex Connect** en la barra lateral. La página del complemento contiene el panel de actualización y el editor de la conexión. La antigua entrada Settings → ajustes de complementos ya no se utiliza, y Settings → Models ya no contiene un editor duplicado de Connect.

- **Account & quota:** alterna entre **suscripción de ChatGPT** y **OpenAI API**, revisa la cuenta y la cuota y guarda la clave API. Los ajustes de red y capacidades se aplican a ChatGPT, no a la conexión API.
- **Models:** usa **Fetch models**, selecciona los modelos que quieras y guarda explícitamente. Obtenerlos no habilita todos los modelos descubiertos ni cambia el modelo predeterminado. Ambos modos muestran solo niveles de esfuerzo admitidos por el modelo seleccionado, hasta Max, incluido Off cuando el modelo lo anuncia; Ultra y Persistent nunca se ofrecen. Si una conversación antigua aún muestra un nivel no admitido, vuelve a seleccionar un esfuerzo en esa misma conversación; hacer clic solo en el modelo ya seleccionado no borra el valor antiguo.
- El modo se conserva y es ChatGPT de forma predeterminada hasta que cambies explícitamente. Cambiar no cierra la sesión, no revoca claves ni altera llamadas en curso; termina antes el trabajo activo. Las opciones API llevan un sufijo API y usan internamente el prefijo `api.`, de modo que una opción de suscripción no autorice silenciosamente una llamada API de pago. El historial portable se envía al servicio seleccionado en la siguiente solicitud; el acceso al proyecto, los parámetros admitidos, los límites de contexto y la facturación siguen aplicándose.
- **Clave API:** introdúcela solo en el campo enmascarado de Account. Se guarda por separado en el servicio local de credenciales de DSH, no en la configuración de Connect ni en una referencia de entorno compartida, y nunca debe pegarse en el chat. Guardar una clave no cambia el modelo predeterminado. El modo API no muestra barras de uso, saldo ni cuota restante; el uso de API se factura por separado de ChatGPT. Quitar la clave requiere confirmación y no la revoca en OpenAI.

## Actualizaciones

La página del complemento lee las etiquetas de GitHub de este repositorio y muestra la versión actual y la última versión publicada. **Volver a comprobar** actualiza la comprobación. Si existe una versión más reciente y DSH indica que esta copia procede del repositorio Git esperado, aparece **Actualizar a vX**. El gestor de complementos nativo de DSH desactiva brevemente el complemento, quita la copia anterior, instala la especificación Git fijada al commit y restaura la versión anterior si falla la instalación. En algunos casos hay que reiniciar DSH; sigue el aviso de reinicio de la página y espera a que termine el trabajo activo.

Los resultados de la comprobación se guardan en caché durante aproximadamente una hora. Los errores de red o del límite de la API de GitHub muestran un mensaje y mantienen disponibles las descargas de Releases; una comprobación fallida no demuestra que la versión instalada esté al día. En copias `.tgz` y de Release, descarga el nuevo archivo desde **Releases** y sustituye el paquete mediante el gestor de complementos de DSH. No edites el perfil a mano, no elimines módulos instalados y no cierres sesión para actualizar.

## Seguridad y datos

- Usa solo una instalación de DSH, una cuenta y un equipo local de confianza. El archivo local de credenciales predeterminado de DSH no es una bóveda cifrada; protégelo frente a otros programas y agentes con acceso como tu usuario del sistema operativo. No pegues claves en el chat ni en registros.
- La gestión de claves requiere el navegador del propietario con sesión iniciada, un listener solo de loopback y las API actuales de admisión y registro de DSH. Las respuestas normales de estado y de lista de modelos nunca incluyen una clave. **Show full key** es una acción explícita de solo lectura en modo API; ocúltala manualmente o espera 30 segundos, y evita compartir pantalla mientras esté visible.
- Una actualización fallida del catálogo conserva el último catálogo correcto como datos en caché y no se informa como reciente. Los permisos de cuenta, el despliegue y las cuotas los controla el servicio upstream; un nombre de modelo mencionado en una versión o publicación no demuestra que la cuenta pueda usarlo.
- Deshabilitar el paquete elimina el proveedor `openai-codex` sin borrar credenciales, imágenes generadas ni historial de sesiones. Las funciones actuales de cuenta, cuota, Fast Mode, proxy, búsqueda, imagen y gestión nativa de contexto siguen disponibles con sus ajustes explícitos actuales.

## Atribución

Upstream: dsh-codex-connect de Frank Song y Yan-Zero/dsh-codex de Yan-Zero; se conservan los avisos de los contribuidores. El código de inicio y renovación OAuth deriva de earendil-works/pi (@earendil-works/pi-ai 0.84.4, MIT). La clasificación del estado de actualización y la comparación de versiones se adaptaron de DS Harness Remote 0.7.0 (MIT, Copyright (c) liguobao). Licencia Apache-2.0; se conservan LICENSE y NOTICE. Autor: shuoli-roy.
