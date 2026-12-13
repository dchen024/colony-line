import Anthropic from "@anthropic-ai/sdk";
import { systemPrompt } from "./prompt";
import type { Photo } from "@/lib/photos";
import type { RunTrace } from "./trace";
import { type ToolContext, runTool, toolDefinitionsFor } from "./tools";

export const AGENT_MODEL = process.env.AGENT_MODEL ?? "claude-opus-5-5";
const MAX_STEPS = 6;

const FALLBACK_REPLY =
  "Sorry, I can't help with that here. For anything urgent, call the FFSC front desk at (707) 576-7999.";

let _client: Anthropic | undefined;
const client = () => (_client ??= new Anthropic());

export type HistoryTurn = { role: "user" | "assistant"; text: string };

/** Merge consecutive same-role turns so the conversation strictly alternates and starts with the user. */
function toMessages(history: HistoryTurn[], latest: string, photos: Photo[] = []): Anthropic.MessageParam[] {
  const turns = [...history, { role: "user" as const, text: latest }];
  const out: { role: "user" | "assistant"; text: string }[] = [];
  for (const t of turns) {
    if (!t.text?.trim()) continue;
    const last = out.at(-1);
    if (last && last.role === t.role) last.text += `\n${t.text}`;
    else out.push({ ...t });
  }
  while (out[0]?.role === "assistant") out.shift();
  const messages: Anthropic.MessageParam[] = out.map((t) => ({ role: t.role, content: t.text }));
  // Photos go with the newest user message, image first, then the words.
  const last = messages.at(-1);
  if (photos.length && last?.role === "user") {
    last.content = [
      ...photos.map((p) => ({
        type: "image" as const,
        source: { type: "base64" as const, media_type: p.mediaType as "image/jpeg" | "image/png" | "image/gif" | "image/webp", data: p.base64 },
      })),
      { type: "text" as const, text: String(last.content) },
    ];
  }
  return messages;
}

/**
 * One inbound message → one reply. Our own loop on the stable Messages API, so every
 * tool call goes through runTool (role re-check, validation, audit) before it executes.
 */
export async function runAgent(params: {
  ctx: ToolContext;
  history: HistoryTurn[];
  text: string;
  trace?: RunTrace;
  photos?: Photo[];
}): Promise<{ reply: string; toolsUsed: string[]; blocked: boolean }> {
  const trace = params.trace;
  let blocked = false;
  const { ctx } = params;
  const tools = toolDefinitionsFor(ctx.actor);
  const system = systemPrompt(ctx.actor, ctx.channel);
  const messages = toMessages(params.history, params.text, params.photos);
  const toolsUsed: string[] = [];

  for (let step = 0; step < MAX_STEPS; step++) {
    const thinking = await trace?.begin("model", "Thinking");
    const response = await client().messages.create({
      model: AGENT_MODEL,
      max_tokens: 4000,
      system,
      tools,
      messages,
      output_config: { effort: "low" },
      cache_control: { type: "ephemeral" },
    });

    if (trace && thinking !== undefined) {
      await trace.addTokens(response.usage.input_tokens, response.usage.output_tokens);
      await trace.finish(thinking, response.stop_reason === "refusal" ? "blocked" : "done", response.stop_reason ?? undefined);
    }
    if (response.stop_reason === "refusal") return { reply: FALLBACK_REPLY, toolsUsed, blocked: true };

    const toolUses = response.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    if (response.stop_reason !== "tool_use" || toolUses.length === 0) {
      const text = response.content
        .filter((b): b is Anthropic.TextBlock => b.type === "text")
        .map((b) => b.text)
        .join("\n")
        .trim();
      return { reply: text || FALLBACK_REPLY, toolsUsed, blocked };
    }

    // Keep the assistant turn unchanged (including thinking blocks), then answer every tool call in one user turn.
    messages.push({ role: "assistant", content: response.content });
    const idxs = trace ? await trace.beginMany("tool", toolUses.map((t) => t.name)) : [];
    const results = await Promise.all(
      toolUses.map(async (t, i) => {
        toolsUsed.push(t.name);
        const r = await runTool(t.name, t.input, ctx);
        if (r.blocked) blocked = true;
        trace?.mark(idxs[i], r.blocked ? "blocked" : r.isError ? "error" : "done", r.isError ? r.content : undefined);
        return { type: "tool_result" as const, tool_use_id: t.id, content: r.content, is_error: r.isError };
      }),
    );
    await trace?.flush();
    messages.push({ role: "user", content: results });
  }
  return { reply: "Sorry, that took too many steps. Could you say it a different way?", toolsUsed, blocked };
}
