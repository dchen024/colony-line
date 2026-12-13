import { connection } from "next/server";
import { currentStaff } from "@/lib/auth";
import { readPhoto } from "@/lib/photos";

/** Photos are shown to signed-in staff only. */
export async function GET(_request: Request, { params }: { params: Promise<{ key: string[] }> }) {
  await connection();
  if (!(await currentStaff())) return new Response("unauthorized", { status: 401 });
  const { key } = await params;
  const photo = await readPhoto(key.join("/"));
  if (!photo) return new Response("not found", { status: 404 });
  return new Response(photo.bytes, {
    headers: { "Content-Type": photo.mediaType, "Cache-Control": "private, max-age=3600" },
  });
}
