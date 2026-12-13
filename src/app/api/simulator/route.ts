import { and, like, ne } from "drizzle-orm";
import { connection } from "next/server";
import { z } from "zod";
import { db, schema } from "@/db/client";
import { handleInbound } from "@/lib/inbound";
import { type Photo, isAllowedImage, parseDataUrl, savePhoto } from "@/lib/photos";
import { ROLE_LABELS } from "@/lib/roles";

/**
 * Web phone simulator: lets anyone try the assistant as the public or as one of the
 * FAKE seeded volunteers (never a real admin). Same pipeline as WhatsApp.
 * Turn off with SIMULATOR_ENABLED=false.
 */
const enabled = () => process.env.SIMULATOR_ENABLED !== "false";

// Only fictional seed numbers (555-01xx) can be used as personas.
const FAKE_PREFIX = "+170755501";

export async function GET() {
  await connection();
  if (!enabled()) return Response.json({ personas: [] });
  const rows = await db()
    .select({ phone: schema.people.phone, name: schema.people.name, role: schema.people.role })
    .from(schema.people)
    .where(and(like(schema.people.phone, `${FAKE_PREFIX}%`), ne(schema.people.role, "admin")));
  return Response.json({
    personas: [
      { id: "public", name: "Member of the public", role: "public", label: ROLE_LABELS.public },
      ...rows.map((r) => ({ id: r.phone, name: r.name, role: r.role, label: ROLE_LABELS[r.role] })),
    ],
  });
}

const Body = z.object({
  persona: z.string(),
  sessionId: z.string().regex(/^[a-z0-9]{6,32}$/),
  text: z.string().max(1000),
  lat: z.number().optional(),
  lng: z.number().optional(),
  photo: z.string().max(6_000_000).optional(), // data URL, resized in the browser
});

export async function POST(request: Request) {
  if (!enabled()) return Response.json({ error: "disabled" }, { status: 404 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "bad request" }, { status: 400 });
  const { persona, sessionId, text, lat, lng, photo } = parsed.data;

  // Public persona gets its own per-browser "number" so conversations don't mix.
  const phone = persona === "public" ? `sim:${sessionId}` : persona;
  if (persona !== "public" && !persona.startsWith(FAKE_PREFIX)) {
    return Response.json({ error: "unknown persona" }, { status: 400 });
  }

  try {
    let photos: Photo[] = [];
    if (photo) {
      const img = parseDataUrl(photo);
      if (!img || !isAllowedImage(img.mediaType)) return Response.json({ error: "That image type isn't supported." }, { status: 400 });
      photos = [await savePhoto(img.bytes, img.mediaType, { channel: "web", phone })];
    }
    const { reply, actor, toolsUsed } = await handleInbound({ channel: "web", phone, text, lat, lng, photos });
    return Response.json({ reply, role: actor.role, toolsUsed });
  } catch (err) {
    console.error("simulator failed", err);
    return Response.json({ error: "The assistant is unavailable right now." }, { status: 500 });
  }
}
