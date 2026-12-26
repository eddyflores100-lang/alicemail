use std::collections::HashSet;

use serde::Serialize;

#[derive(Debug, Serialize, PartialEq, Eq)]
pub struct PreviewContact {
    pub row_number: usize,
    pub email: String,
    pub first_name: Option<String>,
    pub last_name: Option<String>,
    pub company: Option<String>,
    pub job_title: Option<String>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
pub struct RejectedRow {
    pub row_number: usize,
    pub email: Option<String>,
    pub reason: &'static str,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
pub struct ImportPreview {
    pub accepted: Vec<PreviewContact>,
    pub rejected: Vec<RejectedRow>,
    pub duplicate_count: usize,
    pub total_rows: usize,
}

pub fn preview_csv(input: &[u8]) -> std::result::Result<ImportPreview, String> {
    let mut reader = csv::ReaderBuilder::new()
        .trim(csv::Trim::All)
        .flexible(true)
        .from_reader(input);

    let headers = reader.headers().map_err(|e| e.to_string())?.clone();
    let index = |name: &str| {
        headers
            .iter()
            .position(|header| header.eq_ignore_ascii_case(name))
    };

    let email_idx = index("email").ok_or("CSV must contain an email column")?;
    let permission_idx = index("permission_status");
    let source_idx = index("permission_source");
    let date_idx = index("permission_date");

    let mut seen = HashSet::new();
    let mut accepted = Vec::new();
    let mut rejected = Vec::new();
    let mut duplicate_count = 0;
    let mut total_rows = 0;

    for (offset, record) in reader.records().enumerate() {
        let row_number = offset + 2;
        total_rows += 1;
        let record = match record {
            Ok(record) => record,
            Err(_) => {
                rejected.push(RejectedRow {
                    row_number,
                    email: None,
                    reason: "malformed_csv_row",
                });
                continue;
            }
        };

        let email = record
            .get(email_idx)
            .unwrap_or_default()
            .trim()
            .to_ascii_lowercase();

        if !valid_email(&email) {
            rejected.push(RejectedRow {
                row_number,
                email: (!email.is_empty()).then_some(email),
                reason: "invalid_email",
            });
            continue;
        }

        if !seen.insert(email.clone()) {
            duplicate_count += 1;
            rejected.push(RejectedRow {
                row_number,
                email: Some(email),
                reason: "duplicate_in_file",
            });
            continue;
        }

        let permission = permission_idx
            .and_then(|i| record.get(i))
            .unwrap_or_default()
            .trim()
            .to_ascii_lowercase();
        let source = source_idx
            .and_then(|i| record.get(i))
            .unwrap_or_default()
            .trim();
        let date = date_idx
            .and_then(|i| record.get(i))
            .unwrap_or_default()
            .trim();

        if permission != "granted" || source.is_empty() || date.is_empty() {
            rejected.push(RejectedRow {
                row_number,
                email: Some(email),
                reason: "permission_evidence_missing",
            });
            continue;
        }

        let get = |name: &str| {
            index(name)
                .and_then(|i| record.get(i))
                .map(str::trim)
                .filter(|value| !value.is_empty())
                .map(ToOwned::to_owned)
        };

        accepted.push(PreviewContact {
            row_number,
            email,
            first_name: get("first_name"),
            last_name: get("last_name"),
            company: get("company"),
            job_title: get("job_title"),
        });
    }

    Ok(ImportPreview {
        accepted,
        rejected,
        duplicate_count,
        total_rows,
    })
}

fn valid_email(email: &str) -> bool {
    if email.is_empty() || email.chars().any(char::is_whitespace) {
        return false;
    }
    let Some((local, domain)) = email.split_once('@') else {
        return false;
    };
    !local.is_empty() && domain.contains('.') && !domain.starts_with('.') && !domain.ends_with('.')
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_rows_with_permission_evidence_are_accepted() {
        let csv = b"email,first_name,company,permission_status,permission_source,permission_date\nana@example.com,Ana,Acme,granted,signup_form,2026-12-01\nno@example.com,No,Other,unknown,,,\n";
        let result = preview_csv(csv).unwrap();
        assert_eq!(result.accepted.len(), 1);
        assert_eq!(result.rejected[0].reason, "permission_evidence_missing");
    }

    #[test]
    fn duplicate_addresses_are_rejected() {
        let csv = b"email,permission_status,permission_source,permission_date\na@example.com,granted,signup,2026-12-01\na@example.com,granted,signup,2026-12-01\n";
        let result = preview_csv(csv).unwrap();
        assert_eq!(result.accepted.len(), 1);
        assert_eq!(result.duplicate_count, 1);
    }

    #[test]
    fn invalid_addresses_are_rejected() {
        let csv = b"email,permission_status,permission_source,permission_date\nnot-an-email,granted,signup,2026-12-01\n";
        let result = preview_csv(csv).unwrap();
        assert_eq!(result.accepted.len(), 0);
        assert_eq!(result.rejected[0].reason, "invalid_email");
    }
}
