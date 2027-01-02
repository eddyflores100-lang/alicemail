use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum MessagePurpose {
    Transactional,
    MarketingCampaign,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub struct ProviderCapabilities {
    pub transactional: bool,
    pub marketing_campaigns: bool,
    pub inbound_events: bool,
    pub verified_sender_required: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ProviderPolicyError {
    TransactionalNotSupported,
    MarketingNotSupported,
    SenderNotVerified,
}

pub fn validate_provider(
    purpose: MessagePurpose,
    capabilities: ProviderCapabilities,
    sender_verified: bool,
) -> Result<(), ProviderPolicyError> {
    match purpose {
        MessagePurpose::Transactional if !capabilities.transactional => {
            return Err(ProviderPolicyError::TransactionalNotSupported);
        }
        MessagePurpose::MarketingCampaign if !capabilities.marketing_campaigns => {
            return Err(ProviderPolicyError::MarketingNotSupported);
        }
        _ => {}
    }

    if capabilities.verified_sender_required && !sender_verified {
        return Err(ProviderPolicyError::SenderNotVerified);
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn transactional_provider_cannot_be_used_for_marketing() {
        let cloudflare_email_service = ProviderCapabilities {
            transactional: true,
            marketing_campaigns: false,
            inbound_events: true,
            verified_sender_required: true,
        };

        assert!(validate_provider(
            MessagePurpose::Transactional,
            cloudflare_email_service,
            true
        )
        .is_ok());

        assert_eq!(
            validate_provider(
                MessagePurpose::MarketingCampaign,
                cloudflare_email_service,
                true
            ),
            Err(ProviderPolicyError::MarketingNotSupported)
        );
    }

    #[test]
    fn unverified_sender_is_rejected_when_provider_requires_verification() {
        let provider = ProviderCapabilities {
            transactional: true,
            marketing_campaigns: true,
            inbound_events: true,
            verified_sender_required: true,
        };

        assert_eq!(
            validate_provider(MessagePurpose::MarketingCampaign, provider, false),
            Err(ProviderPolicyError::SenderNotVerified)
        );
    }
}
