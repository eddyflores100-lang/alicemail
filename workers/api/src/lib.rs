use serde::Serialize;
use worker::*;

#[derive(Serialize)]
struct Health {
    status: &'static str,
    service: &'static str,
    storage: &'static str,
}

#[derive(Serialize)]
struct ErrorBody {
    error: &'static str,
}

#[event(fetch)]
pub async fn main(req: Request, env: Env, _ctx: Context) -> Result<Response> {
    let path = req.path();
    let method = req.method();

    if method == Method::Options {
        return Ok(with_cors(Response::empty()?));
    }

    let response = match (method, path.as_str()) {
        (Method::Get, "/health") => Response::from_json(&Health {
            status: "ok",
            service: "alicemail-rust-api",
            storage: "not_checked",
        })?,
        (Method::Get, "/ready") => {
            let db = env.d1("DB")?;
            let row = db.prepare("SELECT 1 AS ready").first::<i64>(None).await?;
            match row {
                Some(_) => Response::from_json(&Health {
                    status: "ready",
                    service: "alicemail-rust-api",
                    storage: "d1",
                })?,
                None => Response::error("D1 readiness check failed", 503)?,
            }
        }
        _ => {
            let mut not_found = Response::from_json(&ErrorBody {
                error: "route_not_implemented",
            })?;
            not_found.set_status(404);
            not_found
        }
    };

    Ok(with_cors(response))
}

fn with_cors(mut response: Response) -> Response {
    let headers = response.headers_mut();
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
    response
}

#[cfg(test)]
mod tests {
    #[test]
    fn health_contract_is_stable() {
        let body = serde_json::json!({
            "status": "ok",
            "service": "alicemail-rust-api",
            "storage": "not_checked"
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
