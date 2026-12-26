import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { getDbPool } from "@/lib/db";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const fromDate = searchParams.get("from");
    const toDate = searchParams.get("to");

    const pool = getDbPool();
    const { rows } = await pool.query(
      `SELECT d.id,
              to_char(d.detected_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI:SS') AS detected_at_ist,
              d.part_type,
              d.size_spec,
              d.color,
              COALESCE(d.sap_code, 'UNMAPPED') AS sap_code,
              COALESCE(s.material_description, '') AS material_description,
              ROUND(d.confidence::numeric, 2) AS confidence_pct,
              d.fused_from,
              CASE WHEN d.revised THEN 'Revised (' || COALESCE(d.revised_from, '') || ')' ELSE 'Auto-Logged' END AS status
       FROM detection_log d
       LEFT JOIN sap_map s ON s.sap_code = d.sap_code
       WHERE ($1::date IS NULL OR (d.detected_at AT TIME ZONE 'Asia/Kolkata')::date >= $1::date)
         AND ($2::date IS NULL OR (d.detected_at AT TIME ZONE 'Asia/Kolkata')::date <= $2::date)
       ORDER BY d.detected_at DESC
       LIMIT 100000`,
      [fromDate || null, toDate || null]
    );

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Detection Report");
    const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });

    const filename = `paintshop_report_${fromDate || "all"}_${toDate || "today"}.xlsx`;
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    console.error("Failed to export XLSX report:", err);
    return NextResponse.json({ error: "Failed to generate report" }, { status: 500 });
  }
}
