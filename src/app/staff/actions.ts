"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { currentStaff, endSession } from "@/lib/auth";
import { acceptDraft, rejectDraft } from "@/lib/drafts";

export type ActionResult = { ok: boolean; message: string } | null;

/** Accept a draft. Only fields the reviewer actually changed count as edits. */
export async function acceptAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await currentStaff();
  if (!user) redirect("/login");
  const id = Number(form.get("draftId"));
  const edits: Record<string, string> = {};
  for (const [key, value] of form.entries()) {
    if (!key.startsWith("f_") || typeof value !== "string") continue;
    const field = key.slice(2);
    if (value !== String(form.get(`o_${field}`) ?? "")) edits[field] = value;
  }
  // Unchecked checkboxes don't submit: a boolean that was true and is now missing was unticked.
  for (const [key, value] of form.entries()) {
    if (key.startsWith("b_") && value === "true" && !form.has(`f_${key.slice(2)}`)) edits[key.slice(2)] = "false";
  }
  try {
    const summary = await acceptDraft(id, user.id, edits);
    revalidatePath("/staff");
    return { ok: true, message: summary };
  } catch (err) {
    return { ok: false, message: (err as Error).message };
  }
}

export async function rejectAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await currentStaff();
  if (!user) redirect("/login");
  try {
    await rejectDraft(Number(form.get("draftId")), user.id);
    revalidatePath("/staff");
    return { ok: true, message: "Rejected." };
  } catch (err) {
    return { ok: false, message: (err as Error).message };
  }
}

export async function logoutAction() {
  await endSession();
  redirect("/login");
}
