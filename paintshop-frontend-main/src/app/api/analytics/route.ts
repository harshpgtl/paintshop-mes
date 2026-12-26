import { NextRequest, NextResponse } from "next/server";
import { getDbPool } from "@/lib/db";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const range = searchParams.get("range") || "today";
    const interval = range === "30d" ? "30 days" : range === "7d" ? "7 days" : "1 day";

    const pool = getDbPool();
    const whereClause =
      range === "today"
        ? `bucket_hour >= date_trunc('day', NOW() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata'`
        : `bucket_hour >= NOW() - $1::interval`;
    const params = range === "today" ? [] : [interval];

    const [totalsRes, byPartRes, byColorRes, hourlyRes] = await Promise.all([
      pool.query(
        `SELECT COALESCE(SUM(total_count), 0)::int AS total_parts,
                COALESCE(SUM(revised_count), 0)::int AS revised_parts
         FROM analytics_hourly
         WHERE ${whereClause}`,
        params
      ),
      pool.query(
        `SELECT part_type, SUM(total_count)::int AS count
         FROM analytics_hourly
         WHERE ${whereClause}
         GROUP BY part_type
         ORDER BY count DESC`,
        params
      ),
      pool.query(
        `SELECT color, SUM(total_count)::int AS count
         FROM analytics_hourly
         WHERE ${whereClause}
         GROUP BY color
         ORDER BY count DESC`,
        params
      ),
      pool.query(
        `SELECT to_char(bucket_hour AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:00') AS hour_ist,
                SUM(total_count)::int AS count
         FROM analytics_hourly
         WHERE ${whereClause}
         GROUP BY bucket_hour
         ORDER BY bucket_hour ASC`,
        params
      ),
    ]);

    return NextResponse.json({
      range,
      timezone: "Asia/Kolkata",
      totalParts: totalsRes.rows[0]?.total_parts ?? 0,
      revisedParts: totalsRes.rows[0]?.revised_parts ?? 0,
      byPartType: byPartRes.rows,
      byColor: byColorRes.rows,
      hourlyTrend: hourlyRes.rows,
    });
  } catch (err) {
    console.error("Failed to fetch analytics:", err);
    return NextResponse.json({ error: "Failed to load analytics" }, { status: 500 });
  }
}
