PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS tenants (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE,
 status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS users (
 id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, display_name TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS memberships (
 tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 role TEXT NOT NULL CHECK(role IN ('owner','admin','editor','analyst','viewer')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(tenant_id,user_id)
);
CREATE TABLE IF NOT EXISTS audience_lists (
 id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
 name TEXT NOT NULL, description TEXT, source_label TEXT, created_by TEXT REFERENCES users(id),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(tenant_id,name), UNIQUE(id,tenant_id)
);
CREATE TABLE IF NOT EXISTS contacts (
 id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
 email_normalized TEXT NOT NULL, email_display TEXT NOT NULL, first_name TEXT, last_name TEXT,
 company TEXT, job_title TEXT, country TEXT, tags_json TEXT NOT NULL DEFAULT '[]',
 source TEXT, contact_status TEXT NOT NULL DEFAULT 'active'
 CHECK(contact_status IN ('active','do_not_contact','invalid','archived')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(tenant_id,email_normalized), UNIQUE(id,tenant_id)
);
CREATE INDEX IF NOT EXISTS idx_contacts_tenant_company ON contacts(tenant_id,company);
CREATE TABLE IF NOT EXISTS list_members (
 tenant_id TEXT NOT NULL, list_id TEXT NOT NULL REFERENCES audience_lists(id) ON DELETE CASCADE,
 contact_id TEXT NOT NULL, added_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(list_id,contact_id),
 FOREIGN KEY(list_id,tenant_id) REFERENCES audience_lists(id,tenant_id) ON DELETE CASCADE,
 FOREIGN KEY(contact_id,tenant_id) REFERENCES contacts(id,tenant_id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS consent_records (
 id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, contact_id TEXT NOT NULL, purpose TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('granted','withdrawn','unknown')), source TEXT NOT NULL,
 evidence_ref TEXT, captured_at TEXT NOT NULL, expires_at TEXT,
 FOREIGN KEY(contact_id,tenant_id) REFERENCES contacts(id,tenant_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_consent_contact ON consent_records(tenant_id,contact_id,captured_at DESC);
CREATE TABLE IF NOT EXISTS suppressions (
 id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
 email_normalized TEXT NOT NULL,
 reason TEXT NOT NULL CHECK(reason IN ('unsubscribe','complaint','hard_bounce','manual','unknown_permission')),
 source_event_id TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(tenant_id,email_normalized)
);
CREATE TABLE IF NOT EXISTS sender_connections (
 id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
 provider TEXT NOT NULL, display_name TEXT NOT NULL, from_email TEXT NOT NULL,
 credential_secret_name TEXT NOT NULL, verified_at TEXT,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','verified','paused','error')),
 provider_limit_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(tenant_id,from_email), UNIQUE(id,tenant_id)
);
CREATE TABLE IF NOT EXISTS designs (
 id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
 kind TEXT NOT NULL CHECK(kind IN ('email','landing_page')), name TEXT NOT NULL,
 version INTEGER NOT NULL DEFAULT 1, document_json TEXT NOT NULL, preview_r2_key TEXT,
 created_by TEXT REFERENCES users(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(tenant_id,kind,name,version), UNIQUE(id,tenant_id)
);
CREATE TABLE IF NOT EXISTS campaigns (
 id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
 name TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'draft'
 CHECK(status IN ('draft','review','approved','scheduled','running','paused','completed','cancelled')),
 audience_list_id TEXT REFERENCES audience_lists(id), sender_connection_id TEXT REFERENCES sender_connections(id),
 email_design_id TEXT REFERENCES designs(id), landing_design_id TEXT REFERENCES designs(id),
 scheduled_at TEXT, approved_by TEXT REFERENCES users(id), approved_at TEXT,
 created_by TEXT REFERENCES users(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(id,tenant_id),
 FOREIGN KEY(audience_list_id,tenant_id) REFERENCES audience_lists(id,tenant_id),
 FOREIGN KEY(sender_connection_id,tenant_id) REFERENCES sender_connections(id,tenant_id),
 FOREIGN KEY(email_design_id,tenant_id) REFERENCES designs(id,tenant_id),
 FOREIGN KEY(landing_design_id,tenant_id) REFERENCES designs(id,tenant_id)
);
CREATE INDEX IF NOT EXISTS idx_campaigns_tenant_status ON campaigns(tenant_id,status);
CREATE TABLE IF NOT EXISTS campaign_recipients (
 id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
 contact_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending'
 CHECK(status IN ('pending','queued','sent','delivered','replied','bounced','suppressed','failed','cancelled')),
 provider_message_id TEXT, idempotency_key TEXT NOT NULL UNIQUE, sent_at TEXT, last_event_at TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(campaign_id,tenant_id) REFERENCES campaigns(id,tenant_id) ON DELETE CASCADE,
 FOREIGN KEY(contact_id,tenant_id) REFERENCES contacts(id,tenant_id) ON DELETE CASCADE,
 UNIQUE(campaign_id,contact_id)
);
CREATE INDEX IF NOT EXISTS idx_campaign_recipients_queue ON campaign_recipients(tenant_id,campaign_id,status);
CREATE TABLE IF NOT EXISTS message_events (
 id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
 campaign_id TEXT REFERENCES campaigns(id), contact_id TEXT, provider_event_id TEXT,
 event_type TEXT NOT NULL, payload_json TEXT NOT NULL DEFAULT '{}', occurred_at TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(tenant_id,provider_event_id),
 FOREIGN KEY(campaign_id,tenant_id) REFERENCES campaigns(id,tenant_id),
 FOREIGN KEY(contact_id,tenant_id) REFERENCES contacts(id,tenant_id)
);
CREATE TABLE IF NOT EXISTS crm_opportunities (
 id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
 contact_id TEXT NOT NULL, campaign_id TEXT REFERENCES campaigns(id), title TEXT NOT NULL,
 stage TEXT NOT NULL DEFAULT 'new' CHECK(stage IN ('new','qualified','proposal','won','lost','nurture')),
 value_minor INTEGER, currency TEXT, owner_user_id TEXT REFERENCES users(id), outcome TEXT,
 next_revisit_at TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(id,tenant_id),
 FOREIGN KEY(contact_id,tenant_id) REFERENCES contacts(id,tenant_id) ON DELETE CASCADE,
 FOREIGN KEY(campaign_id,tenant_id) REFERENCES campaigns(id,tenant_id)
);
CREATE INDEX IF NOT EXISTS idx_opportunities_revisit ON crm_opportunities(tenant_id,next_revisit_at);
CREATE TABLE IF NOT EXISTS crm_tasks (
 id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
 contact_id TEXT, opportunity_id TEXT REFERENCES crm_opportunities(id) ON DELETE CASCADE,
 title TEXT NOT NULL, due_at TEXT, status TEXT NOT NULL DEFAULT 'open'
 CHECK(status IN ('open','done','cancelled')), assigned_to TEXT REFERENCES users(id),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(contact_id,tenant_id) REFERENCES contacts(id,tenant_id),
 FOREIGN KEY(opportunity_id,tenant_id) REFERENCES crm_opportunities(id,tenant_id)
);
CREATE TABLE IF NOT EXISTS agent_runs (
 id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
 agent_name TEXT NOT NULL, status TEXT NOT NULL
 CHECK(status IN ('proposed','approved','rejected','completed','failed')),
 input_ref TEXT, proposal_json TEXT NOT NULL, approved_by TEXT REFERENCES users(id),
 approved_at TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS audit_events (
 id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
 actor_type TEXT NOT NULL CHECK(actor_type IN ('user','agent','system','provider')),
 actor_id TEXT, action TEXT NOT NULL, resource_type TEXT NOT NULL, resource_id TEXT,
 metadata_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_audit_tenant_time ON audit_events(tenant_id,created_at DESC);
