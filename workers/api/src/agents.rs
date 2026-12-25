use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum AgentRole {
    CampaignPlanner,
    AudienceAnalyst,
    CopyAssistant,
    DesignAssistant,
    ComplianceReviewer,
    QualityReviewer,
    CampaignAnalyst,
    CrmAssistant,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ProposedAction {
    Analyze,
    DraftContent,
    PreviewDesign,
    SuggestSegment,
    ProposeCrmTask,
    ChangeAudience,
    LaunchCampaign,
    SendMessage,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct AgentProposal {
    pub id: String,
    pub role: AgentRole,
    pub action: ProposedAction,
    pub summary: String,
    pub payload_json: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct HumanApproval {
    pub user_id: String,
    pub approved_at: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum GateError {
    HumanApprovalRequired,
    PermissionEvidenceRequired,
    ContactSuppressed,
}

pub fn requires_human_approval(action: ProposedAction) -> bool {
    matches!(
        action,
        ProposedAction::ChangeAudience
            | ProposedAction::LaunchCampaign
            | ProposedAction::SendMessage
    )
}

pub fn authorize_action(
    action: ProposedAction,
    approval: Option<&HumanApproval>,
) -> Result<(), GateError> {
    if requires_human_approval(action) && approval.is_none() {
        return Err(GateError::HumanApprovalRequired);
    }
    Ok(())
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ContactEligibility {
    pub permission_documented: bool,
    pub suppressed: bool,
    pub unsubscribed: bool,
    pub complained: bool,
    pub hard_bounced: bool,
}

pub fn contact_is_eligible(contact: ContactEligibility) -> Result<(), GateError> {
    if !contact.permission_documented {
        return Err(GateError::PermissionEvidenceRequired);
    }
    if contact.suppressed || contact.unsubscribed || contact.complained || contact.hard_bounced {
        return Err(GateError::ContactSuppressed);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn agents_can_prepare_but_cannot_launch_without_human_approval() {
        assert!(authorize_action(ProposedAction::DraftContent, None).is_ok());
        assert_eq!(
            authorize_action(ProposedAction::LaunchCampaign, None),
            Err(GateError::HumanApprovalRequired)
        );
    }

    #[test]
    fn a_human_approval_is_required_for_external_messages() {
        let approval = HumanApproval {
            user_id: "owner-1".to_string(),
            approved_at: "2026-12-25T12:00:00Z".to_string(),
        };
        assert!(authorize_action(ProposedAction::SendMessage, Some(&approval)).is_ok());
    }

    #[test]
    fn permission_and_suppression_are_checked_independently() {
        let no_permission = ContactEligibility {
            permission_documented: false,
            suppressed: false,
            unsubscribed: false,
            complained: false,
            hard_bounced: false,
        };
        assert_eq!(
            contact_is_eligible(no_permission),
            Err(GateError::PermissionEvidenceRequired)
        );

        let unsubscribed = ContactEligibility {
            permission_documented: true,
            suppressed: false,
            unsubscribed: true,
            complained: false,
            hard_bounced: false,
        };
        assert_eq!(
            contact_is_eligible(unsubscribed),
            Err(GateError::ContactSuppressed)
        );
    }
}
