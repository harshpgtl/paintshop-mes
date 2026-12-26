import { NextRequest, NextResponse } from "next/server";
import { getDbPool } from "@/lib/db";
import { getIdempotentResponse, setIdempotentResponse } from "@/lib/idempotency";

export async function GET() {
  try {
    const pool = getDbPool();
    const { rows } = await pool.query(
      `SELECT f.id, f.event_id, f.issue_type, f.note, f.flagged_by, f.status, f.created_at,
              d.part_type, d.color, d.sap_code
       FROM issue_flags f
       JOIN detection_log d ON d.id = f.event_id
       ORDER BY f.created_at DESC
       LIMIT 100`
    );
    return NextResponse.json({ items: rows });
  } catch (err) {
    console.error("Failed to fetch issue_flags:", err);
    return NextResponse.json({ error: "Failed to load flags" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const idemKey = req.headers.get("idempotency-key");
  const cached = getIdempotentResponse(idemKey);
  if (cached) {
    return NextResponse.json(cached.body, { status: cached.status });
  }

  try {
    const body = await req.json();
    const eventId = Number(body.eventId);
    const issueType = String(body.issueType || "").trim();
    const note = body.note ? String(body.note).trim() : null;
    const flaggedBy = body.flaggedBy ? Number(body.flaggedBy) : null;

    if (!eventId || !issueType) {
      return NextResponse.json({ error: "eventId and issueType are required" }, { status: 400 });
    }

    const pool = getDbPool();
    const { rows } = await pool.query(
      `INSERT INTO issue_flags (event_id, issue_type, note, flagged_by)
       VALUES ($1, $2, $3, $4)
       RETURNING id, event_id, issue_type, note, flagged_by, status, created_at`,
      [eventId, issueType.slice(0, 32), note, flaggedBy]
    );

    const payload = { item: rows[0] };
    setIdempotentResponse(idemKey, 201, payload);
    return NextResponse.json(payload, { status: 201 });
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr?.code === "23505") {
      const conflict = { error: "This issue is already flagged for this detection by this user" };
      setIdempotentResponse(idemKey, 409, conflict);
      return NextResponse.json(conflict, { status: 409 });
    }
    console.error("Failed to create issue_flag:", err);
    return NextResponse.json({ error: "Failed to create flag" }, { status: 500 });
  }
}
