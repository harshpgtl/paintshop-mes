import { NextRequest, NextResponse } from "next/server";
import { getDbPool } from "@/lib/db";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const limit = Math.min(200, Math.max(1, Number(searchParams.get("limit") || 50)));
    const offset = (page - 1) * limit;

    const pool = getDbPool();
    const [rowsRes, countRes, todayRes] = await Promise.all([
      pool.query(
        `SELECT id, part_type, size_spec, color, sap_code, confidence, fused_from, revised, revised_from, detected_at
         FROM detection_log
         ORDER BY detected_at DESC
         LIMIT $1 OFFSET $2`,
        [limit, offset]
      ),
      pool.query(`SELECT COUNT(*)::int AS total FROM detection_log`),
      pool.query(`SELECT COUNT(*)::int AS today_count FROM detection_log WHERE detected_at >= CURRENT_DATE`),
    ]);

    return NextResponse.json({
      items: rowsRes.rows,
      total: countRes.rows[0]?.total ?? 0,
      todayCount: todayRes.rows[0]?.today_count ?? 0,
      page,
      limit,
    });
  } catch (err) {
    console.error("Failed to fetch detections:", err);
    return NextResponse.json({ error: "Failed to load detections" }, { status: 500 });
  }
}
