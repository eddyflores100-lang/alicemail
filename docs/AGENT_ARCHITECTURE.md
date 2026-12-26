# AliceMail agent architecture

## Single coordinator

Alice Orchestrator is the only task router. Specialist roles are not independent agents and cannot delegate to one another. The coordinator assigns one bounded task, records its result, and checks the applicable policy gate.

## Implemented in this revision

- Rust task routing for campaign analysis, audience review, campaign planning, design review, compliance review, and CRM revisit preparation.
- Confirmed-outcome analyst calculations: reply rate = confirmed replies / confirmed deliveries; conversion rate = won CRM opportunities / confirmed deliveries.
- The analyst does not use opens or clicks as conversions and returns no rates when there are no confirmed deliveries.
- Contact eligibility rejects missing permission evidence, unsubscribes, complaints, hard bounces, and suppressed contacts.
- Audience changes, campaign launches, and outbound messages require explicit human approval.
- The legacy Next.js agent now saves generated replies as drafts; it no longer auto-sends agent-generated replies.
- Reply classification no longer assumes the sender is selling TechDigital services.

## Not yet production-operational

The Rust Worker source is not deployed in the Cloudflare account. The alicemail-api-staging Worker does not currently exist in the account, and the account has reached its D1 database quota (10/10), so a dedicated D1 database could not be provisioned. The existing databases belong to other applications and must not be repurposed.

The current Pages UI is still a browser-session prototype. It does not yet call the Rust coordinator or persist its data. The specialist assignments in Rust are routing contracts, not proof that all specialist tools have been connected.

## Production activation gates

1. Provision an AliceMail-specific persistent database after an approved D1 slot is available, or select a separately provisioned database explicitly assigned to AliceMail.
2. Deploy the Worker and bind its storage, queue, R2 bucket, and required secrets.
3. Add authenticated API routes and tenant isolation before exposing customer data.
4. Connect each specialist to its real, least-privilege tools and persist every run, result, and failure.
5. Validate signed provider webhooks and idempotency for delivery, bounce, complaint, unsubscribe, and reply events.
6. Keep campaign dispatch disabled until permission evidence, suppression checks, verified sender, provider policy, rate limits, and explicit human approval are enforced at execution time.

## Test coverage

The Rust unit tests cover coordinator routing, confirmed metric calculations, zero-delivery handling, contact eligibility, and human-approval gates. They must pass in CI before this branch is considered ready.
