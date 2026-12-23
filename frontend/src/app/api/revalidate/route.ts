import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";

export async function POST(req: NextRequest) {
  try {
    const secret = process.env.REVALIDATE_SECRET;
    if (secret) {
      const provided = req.headers.get("x-revalidate-secret");
      if (provided !== secret) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
    }

    const body = (await req.json().catch(() => ({}))) as {
      paths?: string[];
      tags?: string[];
    };

    const paths = Array.isArray(body.paths) && body.paths.length > 0 ? body.paths : ["/cafe", "/"];
    for (const p of paths) {
      if (typeof p === "string" && p.startsWith("/")) {
        revalidatePath(p);
      }
    }

    const tags = Array.isArray(body.tags) ? body.tags : [];
    for (const t of tags) {
      if (typeof t === "string" && t.trim()) {
        revalidateTag(t.trim(), "max");
      }
    }

    return NextResponse.json({ revalidated: true, paths, tags, now: Date.now() });
  } catch (err) {
    console.error("POST /api/revalidate failed:", err);
    return NextResponse.json({ error: "Revalidation failed" }, { status: 500 });
  }
}
