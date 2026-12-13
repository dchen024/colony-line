/**
 * Who can do what. This file is the single source of truth for permissions.
 * The agent only ever receives the tools listed for the sender's role, and every
 * tool re-checks scope in code (see canSeePlace). The model never decides roles.
 */

export const ROLES = [
  "admin",
  "trapping_coordinator",
  "clinic_coordinator",
  "trapper",
  "caretaker",
] as const;
export type Role = (typeof ROLES)[number];

/** "public" = any number that is not an active invited person. */
export type ActorRole = Role | "public";

export type Actor =
  | { role: "public"; phone: string }
  | { role: Role; phone: string; personId: number; name: string; placeIds: number[] };

export const TOOL_NAMES = [
  "answer_faq",
  "find_other_clinic",
  "report_cats",
  "clinic_availability",
  "book_slot",
  "my_colony_status",
  "my_next_site",
  "site_briefing",
  "log_trap_night",
  "add_count",
  "add_warning",
  "assign_trapper",
  "list_pending",
  "site_lookup",
  "block_day",
  "cancel_booking",
  "check_in_booking",
] as const;
export type ToolName = (typeof TOOL_NAMES)[number];

const EVERYONE: ToolName[] = ["answer_faq", "find_other_clinic", "clinic_availability"];

const TOOLS_BY_ROLE: Record<ActorRole, ToolName[]> = {
  public: [...EVERYONE, "report_cats", "book_slot"],
  caretaker: [...EVERYONE, "report_cats", "book_slot", "my_colony_status", "add_count", "add_warning"],
  trapper: [
    ...EVERYONE,
    "book_slot",
    "my_next_site",
    "site_briefing",
    "log_trap_night",
    "add_count",
    "add_warning",
  ],
  trapping_coordinator: [
    ...EVERYONE,
    "my_next_site",
    "site_briefing",
    "log_trap_night",
    "add_count",
    "add_warning",
    "assign_trapper",
    "list_pending",
    "site_lookup",
  ],
  clinic_coordinator: [...EVERYONE, "book_slot", "list_pending", "site_lookup", "block_day", "cancel_booking", "check_in_booking"],
  admin: [...TOOL_NAMES],
};

export function toolsFor(role: ActorRole): ToolName[] {
  return TOOLS_BY_ROLE[role];
}

export function canUseTool(role: ActorRole, tool: ToolName): boolean {
  return TOOLS_BY_ROLE[role].includes(tool);
}

/** Roles that see every site. Trappers and caretakers only see their assigned places. */
const SEES_ALL_PLACES: ActorRole[] = ["admin", "trapping_coordinator", "clinic_coordinator"];

export function canSeePlace(actor: Actor, placeId: number): boolean {
  if (actor.role === "public") return false;
  if (SEES_ALL_PLACES.includes(actor.role)) return true;
  return actor.placeIds.includes(placeId);
}

/** Which booking kinds a role may create through book_slot. */
export function bookingKindsFor(role: ActorRole): ("public_community" | "trapper")[] {
  switch (role) {
    case "public":
    case "caretaker":
      return ["public_community"];
    case "trapper":
      return ["trapper"];
    case "clinic_coordinator":
    case "admin":
      return ["public_community", "trapper"];
    default:
      return [];
  }
}

/** Roles allowed to open the dashboard (via the LOGIN link). */
export const DASHBOARD_ROLES: Role[] = ["admin", "trapping_coordinator", "clinic_coordinator"];

export function canUseDashboard(role: ActorRole): boolean {
  return role !== "public" && DASHBOARD_ROLES.includes(role);
}

export const ROLE_LABELS: Record<ActorRole, string> = {
  public: "Public",
  caretaker: "Caretaker",
  trapper: "Trapper",
  trapping_coordinator: "Trapping coordinator",
  clinic_coordinator: "Clinic coordinator",
  admin: "Admin",
};
