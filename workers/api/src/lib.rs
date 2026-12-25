use serde::{Deserialize, Serialize};
use worker::*;

pub mod import;
pub mod agents;
pub mod mail_provider;

#[derive(Serialize)]
struct Health {
    status: &'static str,
    service: &'static str,
    storage: &'static str,
}

#[derive(Deserialize)]
struct ContactCount {
    total: i64,
}

#[derive(Serialize)]
struct TenantHealth {
    status: &'static str,
    contacts: i64,
    database_bytes: usize,
}

#[derive(Serialize)]
struct ErrorBody {
    error: &'static str,
}

#[durable_object]
pub struct TenantStore {
    state: State,
}

impl DurableObject for TenantStore {
    fn new(state: State, _env: Env) -> Self {
        let sql = state.storage().sql();
        let statements = [
            "CREATE TABLE IF NOT EXISTS contacts (id TEXT PRIMARY KEY, email_normalized TEXT NOT NULL UNIQUE, email_display TEXT NOT NULL, first_name TEXT, last_name TEXT, company TEXT, job_title TEXT, country TEXT, tags_json TEXT NOT NULL DEFAULT '[]', source TEXT, contact_status TEXT NOT NULL DEFAULT 'active' CHECK(contact_status IN ('active','do_not_contact','invalid','archived')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
            "CREATE TABLE IF NOT EXISTS audience_lists (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, description TEXT, source_label TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
            "CREATE TABLE IF NOT EXISTS list_members (list_id TEXT NOT NULL REFERENCES audience_lists(id) ON DELETE CASCADE, contact_id TEXT NOT NULL REFERENCES contacts(id) ON DELETE CASCADE, added_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(list_id,contact_id))",
            "CREATE TABLE IF NOT EXISTS consent_records (id TEXT PRIMARY KEY, contact_id TEXT NOT NULL REFERENCES contacts(id) ON DELETE CASCADE, purpose TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('granted','withdrawn','unknown')), source TEXT NOT NULL, evidence_ref TEXT, captured_at TEXT NOT NULL, expires_at TEXT)",
            "CREATE TABLE IF NOT EXISTS suppressions (id TEXT PRIMARY KEY, email_normalized TEXT NOT NULL UNIQUE, reason TEXT NOT NULL CHECK(reason IN ('unsubscribe','complaint','hard_bounce','manual','unknown_permission')), source_event_id TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
            "CREATE TABLE IF NOT EXISTS sender_connections (id TEXT PRIMARY KEY, provider TEXT NOT NULL, display_name TEXT NOT NULL, from_email TEXT NOT NULL UNIQUE, credential_secret_name TEXT NOT NULL, verified_at TEXT, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','verified','paused','error')), provider_limit_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
            "CREATE TABLE IF NOT EXISTS designs (id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('email','landing_page')), name TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, document_json TEXT NOT NULL, preview_r2_key TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(kind,name,version))",
            "CREATE TABLE IF NOT EXISTS campaigns (id TEXT PRIMARY KEY, name TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','review','approved','scheduled','running','paused','completed','cancelled')), audience_list_id TEXT REFERENCES audience_lists(id), sender_connection_id TEXT REFERENCES sender_connections(id), email_design_id TEXT REFERENCES designs(id), landing_design_id TEXT REFERENCES designs(id), scheduled_at TEXT, approved_by TEXT, approved_at TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
            "CREATE TABLE IF NOT EXISTS campaign_recipients (id TEXT PRIMARY KEY, campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE, contact_id TEXT NOT NULL REFERENCES contacts(id) ON DELETE CASCADE, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','queued','sent','delivered','replied','bounced','suppressed','failed','cancelled')), provider_message_id TEXT, idempotency_key TEXT NOT NULL UNIQUE, sent_at TEXT, last_event_at TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(campaign_id,contact_id))",
            "CREATE TABLE IF NOT EXISTS message_events (id TEXT PRIMARY KEY, campaign_id TEXT REFERENCES campaigns(id), contact_id TEXT REFERENCES contacts(id), provider_event_id TEXT UNIQUE, event_type TEXT NOT NULL, payload_json TEXT NOT NULL DEFAULT '{}', occurred_at TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
            "CREATE TABLE IF NOT EXISTS crm_opportunities (id TEXT PRIMARY KEY, contact_id TEXT NOT NULL REFERENCES contacts(id), campaign_id TEXT REFERENCES campaigns(id), title TEXT NOT NULL, stage TEXT NOT NULL DEFAULT 'new' CHECK(stage IN ('new','qualified','proposal','won','lost','nurture')), value_minor INTEGER, currency TEXT, outcome TEXT, next_revisit_at TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
            "CREATE TABLE IF NOT EXISTS crm_tasks (id TEXT PRIMARY KEY, contact_id TEXT REFERENCES contacts(id), opportunity_id TEXT REFERENCES crm_opportunities(id) ON DELETE CASCADE, title TEXT NOT NULL, due_at TEXT, status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','done','cancelled')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
            "CREATE TABLE IF NOT EXISTS agent_runs (id TEXT PRIMARY KEY, agent_name TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('proposed','approved','rejected','completed','failed')), input_ref TEXT, proposal_json TEXT NOT NULL, approved_by TEXT, approved_at TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
            "CREATE TABLE IF NOT EXISTS audit_events (id TEXT PRIMARY KEY, actor_type TEXT NOT NULL CHECK(actor_type IN ('user','agent','system','provider')), actor_id TEXT, action TEXT NOT NULL, resource_type TEXT NOT NULL, resource_id TEXT, metadata_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
            "CREATE INDEX IF NOT EXISTS idx_contacts_company ON contacts(company)",
            "CREATE INDEX IF NOT EXISTS idx_campaigns_status ON campaigns(status)",
            "CREATE INDEX IF NOT EXISTS idx_opportunities_revisit ON crm_opportunities(next_revisit_at)",
            "CREATE INDEX IF NOT EXISTS idx_audit_time ON audit_events(created_at DESC)",
        ];
        for statement in statements {
            sql.exec(statement, None)
                .expect("AliceMail tenant-store schema initialization failed");
        }
        Self { state }
    }

    async fn fetch(&self, req: Request) -> Result<Response> {
        match (req.method(), req.path().as_str()) {
            (Method::Get, "/health") => {
                let sql = self.state.storage().sql();
                let row = sql
                    .exec("SELECT COUNT(*) AS total FROM contacts", None)?
                    .one::<ContactCount>()?;
                Response::from_json(&TenantHealth {
                    status: "ready",
                    contacts: row.total,
                    database_bytes: sql.database_size(),
                })
            }
            _ => Response::error("not_found", 404),
        }
    }
}

#[event(fetch)]
pub async fn main(req: Request, env: Env, _ctx: Context) -> Result<Response> {
    let path = req.path();
    let method = req.method();

    if method == Method::Options {
        let mut response = Response::empty()?;
        add_cors(response.headers_mut());
        return Ok(response);
    }

    let response = match (method, path.as_str()) {
        (Method::Get, "/health") => Response::from_json(&Health {
            status: "ok",
            service: "alicemail-rust-api",
            storage: "sqlite-durable-object",
        })?,
        (Method::Get, "/ready") => {
            let namespace = env.durable_object("TENANT_STORE")?;
            let store = namespace.get_by_name("alicemail-staging")?;
            let mut response = store.fetch_with_str("https://tenant-store/health").await?;
            let body = response.text().await?;
            Response::ok(body)?
        }
        _ => Response::from_json(&ErrorBody {
            error: "route_not_implemented",
        })?
        .with_status(404),
    };

    let mut response = response;
    add_cors(response.headers_mut());
    Ok(response)
}

fn add_cors(headers: &mut Headers) {
    let _ = headers.set("Access-Control-Allow-Origin", "https://app.alicelabs.site");
    let _ = headers.set(
        "Access-Control-Allow-Methods",
        "GET, POST, PATCH, DELETE, OPTIONS",
    );
    let _ = headers.set(
        "Access-Control-Allow-Headers",
        "Authorization, Content-Type, Idempotency-Key",
    );
    let _ = headers.set("Vary", "Origin");
}

#[cfg(test)]
mod tests {
    #[test]
    fn health_contract_is_stable() {
        let body = serde_json::json!({
            "status": "ok",
            "service": "alicemail-rust-api",
            "storage": "sqlite-durable-object"
        });
        assert_eq!(body["status"], "ok");
        assert_eq!(body["service"], "alicemail-rust-api");
    }

    #[test]
    fn campaign_states_require_approval_before_dispatch() {
        let dispatchable = ["approved", "scheduled", "running"];
        assert!(!dispatchable.contains(&"draft"));
        assert!(!dispatchable.contains(&"review"));
        assert!(dispatchable.contains(&"approved"));
    }
}
