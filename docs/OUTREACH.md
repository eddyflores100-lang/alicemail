# Centro de outreach de AliceMail

[Panel privado](https://alicemail.alicelabs.space/#outreach) · [Administración de Gmail](https://alicemail.pages.dev/admin/#senders)

## Qué hace el equipo

- **Envío multicuenta**. Elige una campaña, asigna una identidad por paso y vincula MailerLite. Cada dirección utilizada como remitente y para respuestas debe estar verificada por el proveedor. Un token de correo de Gmail, Outlook o Hostinger por sí solo no habilita marketing.
- **Redacción y diseño**. Workers AI analiza el objetivo y las señales elegidas, redacta una serie de tres correos y revisa el texto de la página. Las plantillas locales siguen disponibles. No se incluyen registros de contactos en las instrucciones de mercado.
- **Seguimiento**. Consulta los mensajes recientes y retiene el siguiente paso cuando detecta una respuesta, una baja, un aviso automático o un rebote identificado. El monitor solo lee. Una lectura exitosa no garantiza permisos de envío. Las clasificaciones son indicios y no sustituyen una revisión de la bandeja ni los estados del proveedor.
- **Mercado**. Compara el catálogo guardado con las páginas de productos publicados de Gumroad. La clasificación ordena las coincidencias de tema y señales con un peso limitado para compras y descargas. Las ventas del corte, los recuentos acumulados y las descargas se muestran por separado. Un dato ausente no se convierte en una venta.
- **Prospección**. Investiga noticias, publicaciones, proyectos públicos, empresas e indicadores regionales. Admite extraer buzones de función de páginas que permitan reutilización pegando su texto o HTML. Conservar un resultado crea un contacto corporativo pendiente con la URL original. No se presupone permiso por figurar en un directorio.
- **Control de audiencia**. Excluye contactos sin consentimiento documentado, bajas, quejas, rebotes definitivos, respuestas detectadas y estados de exclusión en el CRM. Se mantiene la distinción entre personas y empresas.

## De una búsqueda a una propuesta

En Prospección elige el tema y una de las ciudades disponibles. Mercado → Evaluar catálogo recupera los productos y ordena los resultados. Selecciona el idioma y pulsa Proponer campaña del catálogo para que los agentes trabajen sobre la primera oferta disponible. Redactar con IA también permite escoger un producto concreto. La propuesta se guarda por separado de las campañas aprobadas. Ábrela, revisa cada correo y elige sus remitentes antes de guardar como borrador. La generación usa la cuota de Workers AI.

## Preparar el primer envío

1. En Buzones, verifica la dirección y completa los permisos del proveedor. En Outreach → Seguimiento, revisa la lectura de cada cuenta.
2. En [MailerLite](https://dashboard.mailerlite.com/integrations/api), genera un token de API. Introdúcelo en Outreach → Envíos → Conectar MailerLite, o configura el secreto `MAILERLITE_TOKEN` en el Worker. El token que introduces en el formulario se envía al servidor para su validación y cifrado. No se escribe en almacenamiento del navegador. El conector de ChatGPT es independiente.
3. Selecciona una lista con permiso para esa oferta. El grupo de MailerLite debe tener exactamente las mismas direcciones activas que el conjunto elegible. El sistema no añade ni reactiva suscriptores de forma automática. En esta versión se muestran hasta 100 grupos y se verifican hasta 1.000 miembros por envío.
4. Prepara la secuencia con Agentes IA o Campañas. Las plantillas deben conservar un enlace de baja visible con `{{unsubscribe_url}}`. Confirma los datos comerciales, dirección postal y dominio en MailerLite. El envío con HTML por API depende de las prestaciones de la cuenta.
5. En Envíos, asigna el buzón por correo. Revisa el asunto, contenido, destinatarios y permiso. Se requiere confirmación por paso. La autorización vence a los diez minutos. Cambiar el borrador o sus destinatarios exige una nueva revisión. El paso no se reenvía si el proveedor devuelve un resultado incierto.
6. Consulta las métricas en Historial. La aceptación de la solicitud no marca la campaña como enviada. Solo un informe remoto que confirme el envío habilita el siguiente intervalo. Antes de un seguimiento verifica la bandeja y vuelve a ajustar el grupo si hay exclusiones. El plazo se calcula de forma conservadora desde la primera confirmación en el informe.
7. Si el proveedor rechaza el HTML o el grupo no coincide, resuelve el requisito en el proveedor. Si hay una respuesta ambigua después de solicitar el envío, comprueba el registro externo antes de continuar.

## Operación en Cloudflare

Pages usa la rama `cloudflare-rust-v2`. El Worker `alicemail-private-v1` se publica aparte con `entry.mjs` como módulo principal y con `index.mjs`, `integration-registry.mjs` y `outreach.mjs`. Mantener las credenciales previas, el depósito R2 privado `STORE`, `AI` y el enlace `MONITOR` a Cloudflare Workflows, clase `MailboxReview`, flujo `alicemail-inbox-review`. Conserva desactivadas las direcciones públicas del Worker.

La revisión se ejecuta por cuenta y espera cuatro horas entre rondas con `step.sleep`. Desde Seguimiento se puede pausar o reanudar. Si está en pausa, el flujo que ya espera termina en su siguiente ciclo. Se revisan hasta ocho mensajes recientes por Gmail y quince por Outlook o Hostinger. No es una sincronización histórica ni una garantía de capturar todas las respuestas. El estado se cifra en R2. El resumen operativo contiene solo hora, proveedor y resultado. No hay envío por temporizador.

Pruebas locales con Node 22 o posterior

`node --test scripts/alicemail*test*`

## Fuentes y decisiones técnicas

- [MailerLite](https://developers.mailerlite.com/api/campaigns) y [grupos](https://developers.mailerlite.com/api/groups) para comprobación de audiencias, campañas y métricas. [Gumroad](https://gumroad.com/api) para el catálogo propio.
- [GDELT](https://blog.gdeltproject.org/gdelt-doc-2-0-api-debuts/), [Google News](https://news.google.com/), [Bluesky](https://docs.bsky.app/), [DEV](https://developers.forem.com/api/v1), [Hacker News](https://hn.algolia.com/api), [npm](https://www.npmjs.com/), [GitHub](https://docs.github.com/en/rest/orgs/orgs) y [ROR](https://ror.readme.io/) para señales y perfiles de organización. El acceso público puede fallar por límites o requerir autenticación. Cada fuente informa su propio estado.
- [Banco Mundial](https://datahelpdesk.worldbank.org/knowledgebase/articles/889392-about-the-indicators-api-documentation) para uso de internet por país. [MET Norway](https://api.met.no/doc/TermsOfService) para la temperatura y un resumen de precipitación de 12 horas, adaptado con licencia [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). El pronóstico se conserva una hora por ciudad.
- Referencias de diseño consultadas en [listmonk](https://github.com/knadh/listmonk), [Mautic](https://github.com/mautic/mautic), [Scrapy](https://github.com/scrapy/scrapy) y [Crawlee](https://github.com/apify/crawlee). Se implementaron componentes propios para separar las tareas, deduplicar, conservar procedencia y aislar fallos. No se instalaron estos proyectos en producción.
