import "server-only";
import type { Json } from "@/types/database";
import { createAdminClient } from "@/lib/supabase/admin";
import { requestMeta } from "@/lib/request";

/** Audit action catalogue — `entity.verb`, enforced by a DB check constraint. */
export type AuditAction =
  | "auth.login"
  | "auth.logout"
  | "auth.password_changed"
  | "organization.registered"
  | "organization.activated"
  | "organization.suspended"
  | "organization.updated"
  | "department.created"
  | "department.updated"
  | "department.deleted"
  | "member.invited"
  | "member.added"
  | "member.updated"
  | "member.deactivated"
  | "member.reactivated"
  | "member.invite_resent"
  | "member.imported"
  | "framework_category.created"
  | "framework_category.updated"
  | "framework_category.deleted"
  | "framework.created"
  | "framework.updated"
  | "framework.status_changed"
  | "framework_version.created"
  | "framework_version.updated"
  | "framework_version.status_changed"
  | "framework_version.made_current"
  | "training_module.created"
  | "training_module.updated"
  | "training_module.status_changed"
  | "training_module.reordered"
  | "training_module.deleted"
  | "training_module.submitted"
  | "training_module.approved"
  | "training_module.changes_requested"
  | "training_module.archived"
  | "training_module.restored"
  | "training_lesson.created"
  | "training_lesson.updated"
  | "training_lesson.reordered"
  | "training_lesson.deleted"
  | "training_asset.uploaded"
  | "training_asset.rejected"
  | "training_asset.deleted"
  | "organization_framework.selected"
  | "organization_framework.removed"
  | "organization_framework.version_changed"
  | "assignment.created"
  | "assignment.updated"
  | "assignment.assignees_added"
  | "assignment.assignee_removed"
  | "assignment.cancelled"
  | "assignment.reminded"
  | "policy.acknowledged"
  | "assessment_question.created"
  | "assessment_question.updated"
  | "assessment_question.deleted"
  | "assessment_question.approved"
  | "assessment_question.retired"
  | "training_module.quiz_updated"
  | "assessment.started"
  | "assessment.submitted"
  | "certificate.revoked"
  | "report.exported"
  | "platform_settings.updated"
  | "storage.abandoned_removed";

export interface AuditEvent {
  action: AuditAction;
  entityType: string;
  entityId?: string | null;
  organizationId?: string | null;
  actorUserId?: string | null;
  metadata?: Record<string, Json>;
}

/**
 * Append an audit record. The actor is the user the server has authenticated
 * — never a value from the request body. Failures are logged, not thrown, so
 * that an audit outage cannot be used to block legitimate operations; they
 * are surfaced in server logs for alerting.
 */
export async function recordAudit(event: AuditEvent): Promise<void> {
  try {
    const { ip, userAgent } = await requestMeta();
    const { error } = await createAdminClient().rpc("record_audit", {
      p_action: event.action,
      p_entity_type: event.entityType,
      p_entity_id: event.entityId ?? undefined,
      p_organization_id: event.organizationId ?? undefined,
      p_actor_user_id: event.actorUserId ?? undefined,
      p_metadata: event.metadata ?? {},
      p_ip: ip ?? undefined,
      p_user_agent: userAgent ?? undefined,
    });
    if (error) console.error("[audit] failed to record", event.action, error.message);
  } catch (err) {
    console.error("[audit] failed to record", event.action, err);
  }
}
