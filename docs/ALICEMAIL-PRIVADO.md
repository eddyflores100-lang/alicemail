# AliceMail privado

[Centro de outreach, monitor y campañas por MailerLite](OUTREACH.md)

[Entrar al panel privado](https://alicemail.alicelabs.space/) · [Abrir la demo pública](https://alicemail.pages.dev/)

La demo se reinicia al recargar. El panel privado requiere el correo autorizado en Cloudflare Access y el código que recibe esa cuenta. El código se introduce únicamente en la pantalla de Access. Los conectores de ChatGPT y AliceMail tienen autorizaciones independientes.

## Conectar un buzón

1. En Buzones, elige una cuenta registrada o añade su correo. Comprueba el proveedor si el dominio es propio.
2. Si aparece «Falta configurar», el administrador configura el proveedor una vez con los pasos de abajo.
3. Pulsa Autorizar, selecciona el mismo correo y concede el acceso. Para Hostinger se usa una clave individual de API configurada en servidor.
4. Pulsa Probar. En Bandeja, elige la cuenta y pulsa Leer bandeja. Se muestran hasta 15 mensajes de entrada y hasta 18 000 caracteres de texto por mensaje. Puedes cambiar el estado leído. «Posible rebote» y «Posible respuesta» son clasificaciones orientativas. No crean bajas automáticas.
5. DNS consulta TXT públicos. Ajusta el selector según el valor de `s=` de la firma DKIM. Un registro publicado no demuestra que un envío haya superado la autenticación. El panel no modifica DNS.
6. Para quitar el acceso OAuth usa Desvincular y revoca el permiso en el proveedor. Para Hostinger elimina el secreto del Worker y revoca el token en Hostinger.

## Administración de proveedores

Registra un cliente web de servidor por proveedor con esta URL de redirección exacta

`https://alicemail.alicelabs.space/api/callback` para Microsoft y `https://alicemail.pages.dev/api/callback` para Gmail.

Abre Cloudflare → Workers & Pages → `alicemail-private-v1` → Settings → Variables and Secrets. Usa tipo Secret, guarda y despliega. También puedes utilizar `npx wrangler secret put NOMBRE --name alicemail-private-v1` en una terminal autenticada. Introduce el valor cuando lo solicite. Nunca lo guardes en el repositorio ni en el navegador de AliceMail. No compartas tokens por chat.

| Proveedor | Secretos del Worker | Configuración |
| --- | --- | --- |
| [Google](https://console.cloud.google.com/apis/credentials) | `GMAIL_ID` y `GMAIL_SECRET` | Habilitar Gmail API, cliente web, consentimiento y usuarios de prueba si corresponde. Alcance `https://www.googleapis.com/auth/gmail.readonly` y, para responder, `gmail.send` |
| [Microsoft](https://entra.microsoft.com/) | `MICROSOFT_ID` y `MICROSOFT_SECRET` | Registro de aplicación web para cuentas personales y organizativas. Microsoft Graph delegado con `User.Read`, `Mail.Read`, `offline_access` y, para responder, `Mail.Send`. Usar el valor del secreto |
| [Hostinger Mail](https://mail.hostinger.com/) | Nombre individual `HOSTINGER_…` mostrado en Buzones → Configurar | Token de la API de correo para esa cuenta, con lectura y gestión del estado de mensajes. La contraseña del buzón y una clave general de hosting no son sustitutos |
| [GitHub](https://github.com/settings/developers) | `GITHUB_ID` y `GITHUB_SECRET` | OAuth App con `read:user` para consultar repositorios públicos |
| [Canva](https://www.canva.com/developers/) | `CANVA_ID` y `CANVA_SECRET` | Connect API con `design:meta:read` para abrir diseños recientes |
| [Cloudflare](https://dash.cloudflare.com/profile/api-tokens) | `PAGES_TOKEN` | Token restringido a la cuenta con lectura de Pages |
| [Gumroad](https://gumroad.com/settings/advanced) | `GUMROAD_TOKEN` | Token para consultar productos de la tienda |

Al regresar a AliceMail, actualiza Conexiones o Buzones. Configurar la aplicación habilita la autorización individual. Si la cuenta del proveedor no ofrece el acceso requerido, quedará pendiente. Las integraciones de diseño y código son de consulta. No se sobrescriben archivos, diseños ni despliegues.

## Usar audiencias, productos y agentes

- En Audiencias descarga la plantilla. Se aceptan archivos con coma o punto y coma, hasta 4 MB. Para clasificar filas usa `audience_type` con `personal` o `corporate`. Si la columna está vacía, se usa el público seleccionado. Una categoría desconocida queda pendiente.
- Se conserva el archivo y número de registro junto con `source`. Las filas sin correo o con permiso incompleto permanecen sin envío. Para ser elegible se requiere correo válido, público, `permission_status=granted`, `permission_source` y `permission_date` válida en formato AAAA-MM-DD. Las bajas, quejas, rebotes definitivos y exclusiones prevalecen. Para corregir un registro selecciona el contacto y pulsa Revisar registro.
- En Productos, registra el enlace HTTPS de la oferta. Confirma que esté permitido para correo y que la atribución de afiliado sea correcta. El catálogo distingue los datos del corte inicial de los recuentos acumulados de la consulta en vivo de Gumroad. Hacker News y npm miden interés técnico, no facturación.
- Preparar lote crea una campaña por producto con plantillas en español. Para personalizar con IA usa Agentes IA o Rehacer. Define país, idioma, objetivo, público, lista y, si los tienes, resultados anteriores. Los informes privados miden actividad interna. No hay atribución automática de ingresos.
- Workers AI analiza, redacta y revisa. Cada ejecución completa utiliza tres consultas sujetas a la cuota de la cuenta. La plantilla local no utiliza IA. El equipo debe revisar datos, idioma, afirmaciones comerciales, enlaces, bajas y permisos antes de utilizar los textos. Evita introducir información personal en las instrucciones.
- Puedes elegir un buzón por mensaje, previsualizar y guardar como borrador. Los días 1, 4 y 8 son sugerencias. Al sustituir una secuencia, se puede recuperar el borrador anterior desde Secuencia. Los diseños quedan en Studio. Los botones apuntan a la URL del producto. La landing se guarda sin publicar.
- El envío requiere MailerLite, consentimiento por oferta y confirmación explícita por paso. No se rota entre cuentas para eludir límites. Consulta [Outreach](OUTREACH.md).

## Operación y límites

La rama `cloudflare-rust-v2` publica `pages-ui` en Pages. La ruta `/api/*` en el dominio privado requiere Access. El servicio `PRIVATE` apunta al Worker `alicemail-private-v1`, desplegado aparte desde `workers/private/entry.mjs`. No publicar el Worker en workers.dev. Mantener los enlaces `AI` y `STORE` (R2 privado), y los secretos de infraestructura `MASTER`, `OWNER`, `ACCESS_AUD`, `ISSUER` y `ACCOUNT`. Nunca sustituir MASTER sin migrar los datos cifrados.

Espacio de propietario único. La primera lectura se inicia con `initial.json` del depósito privado. Los cambios posteriores se almacenan como una instantánea cifrada y se controlan por versión. Las credenciales de OAuth se cifran por separado. El monitor de lectura se puede pausar desde Outreach. El límite del cuerpo de una operación es de 6 millones de caracteres incluyendo la instantánea completa. No está preparado para bases de millones de contactos.

Antes de cerrar espera el aviso de guardado. Si falla la red, reintenta desde el aviso. Si otra pestaña modificó el espacio, conserva los cambios pendientes aparte y recarga antes de repetirlos. El ejemplo no migra las antiguas sesiones del navegador.

Pruebas con Node 22 o superior

`node --test scripts/alicemail-activity.test.cjs scripts/alicemail-private.test.mjs`
