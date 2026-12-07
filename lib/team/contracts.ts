// The room's model outputs for agenda item 2 (Conference room spec 6.4 and 6.7). Models fill these shapes, and code
// checks every one before it publishes (lib/team/growth-checks.ts).
import { z } from "zod";

// Tomás's note. Three bullets from the computed metrics only, and one recommended decision.
export const PipelineNoteV1 = z.object({
  bullets: z.array(z.string().min(1)).length(3),
  recommends: z.object({ channel: z.string().min(1), why: z.string().min(1) }),
});
export type PipelineNoteV1 = z.infer<typeof PipelineNoteV1>;

// A short list, so drafts stay grounded in the deal's stage and source.
export const ACTION_TYPES = ["partner_joint_call", "ambassador_introduction", "community_event_invitation", "follow_up_note", "executive_sponsor_note"] as const;
export const ACTION_LABELS: Record<(typeof ACTION_TYPES)[number], string> = {
  partner_joint_call: "Partner joint call",
  ambassador_introduction: "Ambassador introduction",
  community_event_invitation: "Community event invitation",
  follow_up_note: "Follow-up note",
  executive_sponsor_note: "Executive sponsor note",
};

// A field change the agent proposes and a person applies. It is data, never a tool call. Corner Office cannot write
// to the CRM.
export const ProposedUpdate = z.object({ property: z.string(), from: z.string(), to: z.string(), why: z.string().min(1) });

export const NextActionsV1 = z.object({
  actions: z
    .array(
      z.object({
        deal_id: z.string(),
        type: z.enum(ACTION_TYPES),
        owner: z.string().min(1),
        due: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        recipient_contact_id: z.string(),
        subject: z.string().min(1),
        draft: z.string().min(1),
        proposed_update: ProposedUpdate.nullable(),
      }),
    )
    .length(3),
});
export type NextActionsV1 = z.infer<typeof NextActionsV1>;

// The chief of staff agent's run for the whole sync (Conference room spec 3.8). The opening, a summary and minutes
// for each item, the action items and one follow-up note to the team. Code checks every field before it publishes
// (lib/team/cos-checks.ts), and code stamps the follow-up "Draft, not sent".
export const SyncCosV1 = z.object({
  opening: z.string().min(1),
  items: z
    .array(
      z.object({
        item_id: z.string(),
        summary: z.string().min(1),
        decision: z.string(),
        minutes: z.array(z.string().min(1)).min(2).max(4),
      }),
    )
    .length(3),
  action_items: z
    .array(z.object({ item_id: z.string(), owner: z.string(), task: z.string().min(1), due: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }))
    .min(3)
    .max(6),
  follow_up: z.object({ subject: z.string().min(1), body: z.string().min(1) }),
});
export type SyncCosV1 = z.infer<typeof SyncCosV1>;
