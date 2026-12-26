# AliceMail 2.0

**AliceMail** es una plataforma de gestión de audiencias con permiso documentado, diseño de mensajes, campañas revisadas y seguimiento CRM. La arquitectura objetivo usa Cloudflare y Rust; no depende de Docker ni de una VM.

> **Estado de despliegue:** la interfaz pública es una demo de Pages. El backend Rust está en desarrollo y no está desplegado todavía. No se deben introducir datos reales de clientes ni credenciales en la demo.

## Arquitectura objetivo

- **Frontend:** Cloudflare Pages (`pages-ui/`).
- **API y coordinación:** Cloudflare Workers con Rust (`workers/api/`).
- **Estado por workspace:** SQLite en Durable Objects.
- **Archivos y diseños:** R2.
- **Trabajo asíncrono:** Queues.
- **Coordinación IA:** un único Alice Orchestrator asigna tareas a especialistas acotados.
- **Proveedores de correo:** APIs y webhooks de proveedores compatibles; Workers no es un servidor SMTP/IMAP.

## Alice Orchestrator

Un solo coordinador recibe la tarea, decide qué especialista la ejecuta y registra el resultado. Los especialistas no se delegan trabajo entre ellos.

| Especialista | Responsabilidad |
|---|---|
| Analista de resultados | Calcula métricas a partir de eventos confirmados de entrega, respuestas y oportunidades ganadas. |
| Analista de audiencia | Revisa calidad, duplicados, permisos y supresiones. |
| Planificador | Organiza campañas y crea borradores revisables. |
| Diseñador | Prepara contenido y previews de email/landing pages. |
| Revisor de cumplimiento | Comprueba permisos, bajas, quejas, rebotes y políticas. |
| Asistente CRM | Prepara tareas y revisitas basadas en actividad registrada. |

El enrutamiento central, las reglas de elegibilidad, los controles de aprobación y el cálculo de métricas confirmadas están implementados en `workers/api/src/agents.rs`. Consulta [docs/AGENT_ARCHITECTURE.md](docs/AGENT_ARCHITECTURE.md) para separar lo implementado de lo que todavía falta desplegar.

## Seguridad y límites de operación

- Contactos sin evidencia de permiso no son elegibles.
- Bajas, quejas, rebotes permanentes y supresiones bloquean nuevos envíos.
- Las aperturas no son conversiones. El analista no calcula tasas sin entregas confirmadas.
- Las modificaciones de audiencia, activaciones de campaña y mensajes salientes requieren aprobación humana.
- El agente heredado guarda las respuestas generadas como borradores; no las envía automáticamente.
- No se deben almacenar claves API en el navegador.
- No se habilita envío real hasta contar con proveedor verificado, webhooks firmados, idempotencia, límites, autenticación y auditoría.

## Estado actual

| Componente | Estado |
|---|---|
| UI Pages | Desplegada como demostración; guarda datos solo en la sesión del navegador. |
| Coordinador Rust | Enrutamiento y contratos de asignación implementados con pruebas unitarias. |
| Analista Rust | Cálculos de respuesta/conversión sobre métricas confirmadas y pruebas unitarias. |
| Controles Rust | Elegibilidad de contactos y aprobación humana implementados con pruebas. |
| Worker Cloudflare | Código fuente en el repo; aún no desplegado en la cuenta. |
| API conectada a la UI | Pendiente. |
| Base de datos de AliceMail | Pendiente. La cuenta Cloudflare alcanzó el límite de 10 bases D1; no se reutilizará una base perteneciente a otro proyecto. |
| Integración de proveedores | Pendiente. |
| Agentes especialistas conectados a herramientas persistentes | Pendiente. |

## Demo

- **Interfaz:** https://alicemail.pages.dev
- **Código:** rama [cloudflare-rust-v2](https://github.com/eddyflores100-lang/alicemail/tree/cloudflare-rust-v2)
- **Pull request:** [PR #1](https://github.com/eddyflores100-lang/alicemail/pull/1)

La demo no es el sistema de producción. No envía correos ni ofrece persistencia multiusuario.

## Desarrollo

```bash
bun install
bun run lint
bun run build
```

Para el Worker Rust:

```bash
cd workers/api
cargo fmt --all -- --check
cargo test
cargo clippy --all-targets --all-features -- -D warnings
```

## Estructura

- `pages-ui/`: frontend de Pages.
- `workers/api/`: Worker Rust, Durable Object y reglas de agentes.
- `cloudflare/migrations/`: esquema de referencia.
- `src/app/` y `src/lib/`: aplicación Next.js heredada y sus módulos.
- `docs/`: arquitectura y estado operativo.