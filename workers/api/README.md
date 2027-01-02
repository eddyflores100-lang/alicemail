# AliceMail Rust API Worker

First deployable Rust Worker slice. It intentionally exposes only health/readiness endpoints until authentication, tenant scoping, provider adapters and webhook verification are implemented and tested.

## Binding
- DB: Cloudflare D1 database binding (staging only).

## Local validation
Install Rust and the Cloudflare Workers Rust tooling supported by the current Cloudflare documentation.

    cargo fmt --manifest-path workers/api/Cargo.toml -- --check
    cargo test --manifest-path workers/api/Cargo.toml
    cargo clippy --manifest-path workers/api/Cargo.toml --all-targets -- -D warnings

Do not bind this Worker to production data until tenant-isolation and migration acceptance tests pass.
