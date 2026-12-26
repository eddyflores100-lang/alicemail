# AliceMail 2.0 product specification

## Navigation
- Overview
- Audiences
- Sender connections
- Campaigns
- Studio: email designer, landing-page designer, template library
- CRM: contacts, opportunities, revisit queue, activity timeline
- Agents
- Reports
- Workspace settings: members, integrations, consent/suppression, audit log

## Audience import
1. Upload CSV to a short-lived R2 object.
2. Parse and preview columns; allow field mapping.
3. Validate syntax, duplicates, existing contacts and suppression matches.
4. Require a source and documented permission basis for the intended communication.
5. Import eligible rows; quarantine unknown-permission rows.
6. Show a detailed import report and write an audit event.

## Sender connections
A workspace administrator connects a supported email provider using its OAuth/API flow and selects an already verified sender identity. Credentials are stored only as Cloudflare secrets. D1 stores the secret reference and connection metadata. Provider APIs and signed webhooks are used instead of raw SMTP/IMAP from Workers.

## Studio
Email and landing-page designs are structured JSON documents composed from versioned blocks. Each save creates a new version. Preview rendering sanitizes HTML; custom scripts are prohibited. Templates support accessibility checks, plain-text fallback, responsive preview, link validation and test rendering.

## Campaign workflow
Draft -> audience preview -> compliance review -> content QA -> human approval -> scheduled -> running -> completed/paused.
The dispatcher rechecks eligibility and suppression immediately before provider submission. Delivery uses idempotency keys. Unsubscribe, complaint and hard-bounce events update suppression before the next queued dispatch.

## CRM
A contact timeline combines imports, campaign events, replies, notes, opportunity changes and tasks. Campaign attribution is attached to first and later touches. Revisit tasks require a due date and owner. A request for no further contact overrides all nurture or revisit suggestions.

## Agents
Agents default to propose-only mode. They can prepare drafts, QA reports, response summaries, opportunity suggestions and revisit task proposals. Only a user with the required role can approve campaign launch or outbound replies. The compliance agent vetoes contacts lacking permission or matching suppression.

## Metrics
Primary: delivered, human replies, qualified opportunities, proposals, won/lost outcomes, conversion by campaign and revisit completion. Secondary: bounces, complaints, unsubscribes and opens where lawfully measured. Open tracking is not used to trigger automated follow-ups.
