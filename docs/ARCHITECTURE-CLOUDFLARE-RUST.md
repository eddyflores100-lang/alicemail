# AliceMail 2.0 — Rust + Cloudflare

## Product boundary
AliceMail is a multi-tenant campaign workspace for contacts the tenant is authorised to contact. It separates audience data and consent evidence, sender identities, creative assets, campaign orchestration, CRM outcomes, agent proposals and audit history.

Workers is not an SMTP/IMAP server. Sending and inbound events use supported provider HTTPS APIs and signed webhooks. The platform does not simulate warm-up engagement, rotate accounts to evade limits, or trigger automatic resends from open pixels.

## Runtime
- Rust Workers: authenticated API, domain services and webhook handlers.
- D1: tenant-scoped relational records.
- R2: source imports, design assets and previews.
- Queues: imports, approved dispatch jobs, inbound events and analytics.
- Workflows: durable campaign preparation and approved follow-up sequences.
- Durable Objects: per-tenant coordination, idempotency and rate-limit state.
- Cron Triggers: housekeeping and due CRM tasks.
- Workers AI: optional classification and copy assistance behind a provider interface.
- Static Assets: browser application. No Docker, VM or long-running Node server.

## Modules
1. Workspace, users, roles and tenant isolation.
2. Audiences: CSV import, mapping, validation, deduplication, segments and consent.
3. Sender connections: provider, verified identity, secret reference and webhook status.
4. Studio: versioned email templates and landing-page documents.
5. Campaigns: draft, review, approval, scheduled, running, paused and completed.
6. Delivery: provider adapters, idempotency, retries and suppression checks.
7. Inbox: inbound webhooks, thread association and reply classification.
8. CRM: contact timeline, opportunities, outcomes, owner and revisit tasks.
9. Agents: planner, audience analyst, copy, design, compliance, QA, analyst and CRM assistant.
10. Audit: append-only actor/action records and approvals.

## Agent policy
Agents may inspect tenant-authorised data, suggest segments, draft content, render previews, classify replies and propose CRM tasks. They cannot infer permission from a purchased or scraped list, bypass suppression, evade provider limits, launch a campaign, or send follow-ups without human approval. Every action is tenant-scoped, permission-checked, idempotent and audited. Unsubscribe, complaint and hard-bounce events are applied before any subsequent dispatch.

## Migration
1. Back up the existing SQLite database.
2. Map legacy leads, campaigns and events into tenant-scoped D1 records.
3. Quarantine contacts without traceable permission.
4. Map unsubscribed, rejected and bounced records into tenant suppression.
5. Migrate templates and sender metadata, never plaintext credentials.
6. Verify counts and referential integrity before cutover.
The current main deployment remains untouched until staging passes acceptance tests.

## Phases
- P0: Rust API skeleton, schema, CI and threat model.
- P1: authentication, RBAC, tenant boundary, CSV preview/import, consent and suppression.
- P2: sender provider adapters and signed webhooks.
- P3: Studio and template versioning.
- P4: campaign approvals, queue dispatcher and inbound replies.
- P5: CRM attribution, opportunities and revisit tasks.
- P6: agents in propose-only mode, evaluation and controlled activation.
- P7: staged deployment, data migration and cutover.

## Acceptance criteria
- Tenant A cannot read or mutate Tenant B records.
- CSV preview never sends; import reports invalid, duplicate and suppressed rows.
- Dispatch requires an approved campaign version and an eligible contact.
- Suppression is checked at enqueue and immediately before provider dispatch.
- Repeated queue deliveries cannot create duplicate sends.
- Provider credentials live in Cloudflare secrets, never D1 or browser storage.
- Webhook signatures are verified and replay-protected.
- Agent proposals are attributable and require approval for external side effects.
- CRM records campaign source, response, qualified opportunity, conversion and revisit.
- No production DNS, database or VM is changed during staging.
