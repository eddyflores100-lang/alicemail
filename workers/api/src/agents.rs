use serde::{Deserialize, Serialize};

/// Roles are workers controlled by the single Alice Orchestrator.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum AgentRole {
    Orchestrator,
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

/// Metrics accepted by the analyst. Counts must come from persisted provider/CRM events.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
pub struct ConfirmedMetrics {
    pub delivered: u64,
    pub replies: u64,
    pub opportunities_won: u64,
    pub hard_bounces: u64,
    pub complaints: u64,
    pub unsubscribes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct AnalystReport {
    pub source: &'static str,
    pub delivered: u64,
    pub replies: u64,
    pub opportunities_won: u64,
    pub hard_bounces: u64,
    pub complaints: u64,
    pub unsubscribes: u64,
    pub reply_rate: Option<f64>,
    pub conversion_rate: Option<f64>,
    pub notes: Vec<&'static str>,
}

/// Computes only confirmed outcomes. Opens and clicks are intentionally excluded.
pub fn analyze_confirmed_metrics(metrics: ConfirmedMetrics) -> AnalystReport {
    let reply_rate =
        (metrics.delivered > 0).then_some(metrics.replies as f64 / metrics.delivered as f64);
    let conversion_rate = (metrics.delivered > 0)
        .then_some(metrics.opportunities_won as f64 / metrics.delivered as f64);

    let mut notes = Vec::new();
    if metrics.delivered == 0 {
        notes.push("No hay entregas confirmadas; las tasas no se calculan.");
    }
    if metrics.replies > metrics.delivered {
        notes.push("Las respuestas superan las entregas; revisa la conciliación de eventos.");
    }
    if metrics.opportunities_won > metrics.replies {
        notes.push("Las oportunidades ganadas superan las respuestas; revisa la atribución CRM.");
    }
    if metrics.complaints > 0 {
        notes.push("Hay quejas registradas; revisar supresión y salud del remitente.");
    }
    if metrics.hard_bounces > 0 {
        notes.push("Hay rebotes permanentes; excluir esas direcciones.");
    }

    AnalystReport {
        source: "persisted_provider_and_crm_events",
        delivered: metrics.delivered,
        replies: metrics.replies,
        opportunities_won: metrics.opportunities_won,
        hard_bounces: metrics.hard_bounces,
        complaints: metrics.complaints,
        unsubscribes: metrics.unsubscribes,
        reply_rate,
        conversion_rate,
        notes,
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum CoordinatorTask {
    AnalyzeCampaignResults,
    ReviewAudience,
    DraftCampaign,
    ReviewDesign,
    ReviewCompliance,
    PrepareCrmRevisits,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub struct Assignment {
    pub role: AgentRole,
    pub action: ProposedAction,
}

/// One coordinator owns routing; specialists never dispatch tasks to one another.
pub fn assign_task(task: CoordinatorTask) -> Assignment {
    match task {
        CoordinatorTask::AnalyzeCampaignResults => Assignment {
            role: AgentRole::CampaignAnalyst,
            action: ProposedAction::Analyze,
        },
        CoordinatorTask::ReviewAudience => Assignment {
            role: AgentRole::AudienceAnalyst,
            action: ProposedAction::SuggestSegment,
        },
        CoordinatorTask::DraftCampaign => Assignment {
            role: AgentRole::CampaignPlanner,
            action: ProposedAction::DraftContent,
        },
        CoordinatorTask::ReviewDesign => Assignment {
            role: AgentRole::DesignAssistant,
            action: ProposedAction::PreviewDesign,
        },
        CoordinatorTask::ReviewCompliance => Assignment {
            role: AgentRole::ComplianceReviewer,
            action: ProposedAction::Analyze,
        },
        CoordinatorTask::PrepareCrmRevisits => Assignment {
            role: AgentRole::CrmAssistant,
            action: ProposedAction::ProposeCrmTask,
        },
    }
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

    #[test]
    fn orchestrator_routes_every_specialist_task() {
        assert_eq!(
            assign_task(CoordinatorTask::AnalyzeCampaignResults).role,
            AgentRole::CampaignAnalyst
        );
        assert_eq!(
            assign_task(CoordinatorTask::ReviewAudience).role,
            AgentRole::AudienceAnalyst
        );
        assert_eq!(
            assign_task(CoordinatorTask::DraftCampaign).role,
            AgentRole::CampaignPlanner
        );
        assert_eq!(
            assign_task(CoordinatorTask::ReviewDesign).role,
            AgentRole::DesignAssistant
        );
        assert_eq!(
            assign_task(CoordinatorTask::ReviewCompliance).role,
            AgentRole::ComplianceReviewer
        );
        assert_eq!(
            assign_task(CoordinatorTask::PrepareCrmRevisits).role,
            AgentRole::CrmAssistant
        );
    }

    #[test]
    fn analyst_uses_confirmed_deliveries_and_never_open_rates() {
        let report = analyze_confirmed_metrics(ConfirmedMetrics {
            delivered: 100,
            replies: 12,
            opportunities_won: 3,
            hard_bounces: 2,
            complaints: 1,
            unsubscribes: 4,
        });
        assert_eq!(report.reply_rate, Some(0.12));
        assert_eq!(report.conversion_rate, Some(0.03));
        assert_eq!(report.source, "persisted_provider_and_crm_events");
        assert!(report.notes.iter().any(|n| n.contains("quejas")));
    }

    #[test]
    fn analyst_does_not_invent_rates_when_no_delivery_is_confirmed() {
        let report = analyze_confirmed_metrics(ConfirmedMetrics::default());
        assert_eq!(report.reply_rate, None);
        assert_eq!(report.conversion_rate, None);
        assert!(!report.notes.is_empty());
    }
}
