# AliceMail 2.0 — Email provider contract

## Purpose separation

- Marketing campaigns must use a provider whose current terms explicitly allow permission-based marketing campaigns.
- Cloudflare Email Service Email Sending is transactional-only and must not be selected for marketing campaigns.
- Cloudflare Email Routing may be used to receive inbound replies and route them to a Worker.
- Cloudflare Email Service may optionally send account notifications, import reports and transactional alerts, subject to its verified-sender and plan limits.

## Provider adapter requirements

Each adapter must declare capabilities before it can be selected:
- transactional sending;
- marketing campaign sending;
- inbound events/replies;
- verified sender requirement;
- idempotency support;
- delivery, bounce, complaint and unsubscribe webhooks;
- provider rate and daily limits.

A campaign cannot be scheduled against a provider whose marketing capability is false. A sender identity must be verified. Provider credentials are stored as Cloudflare secrets; only the secret reference is stored in tenant data.

## Campaign safety contract

- Only contacts with documented permission for the campaign purpose may enter the eligible audience.
- Unknown permission, unsubscribe, complaint and hard-bounce records are excluded.
- The suppression check runs during preview, enqueue and immediately before dispatch.
- Each provider request carries an idempotency key.
- Human approval is required before any campaign launches.
- The unsubscribe mechanism is visible and functional in every campaign.
- Replies are routed to the CRM timeline; a no-contact request immediately suppresses the address.
- No artificial warm-up, fake engagement, mailbox rotation, scraping, or limit evasion is implemented.

## Cloudflare account constraints

The current account has reached its D1 database limit. The staging design uses SQLite-backed Durable Objects per tenant, plus the staging R2 bucket and queue. D1 can be reconsidered only after a dedicated database slot is available.
