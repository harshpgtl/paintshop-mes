import { NextRequest, NextResponse } from "next/server";
import { getDbPool } from "@/lib/db";
import { getIdempotentResponse, setIdempotentResponse } from "@/lib/idempotency";

const COLOR_HEX_MAP: Record<string, string> = {
  PURE_WHITE: "#FFFFFF",
  POLAR_WHITE: "#F1F5F9",
  COOL_WHITE: "#E2E8F0",
  SLATE_GREY: "#64748B",
  DARK_GREY: "#334155",
  BLACK: "#0F172A",
};

const CACHE_TTL_MS = 60_000;
let cachedPayload: { columns: string[]; items: Record<string, unknown>[] } | null = null;
let cacheExpiresAt = 0;

export async function GET() {
  try {
    const now = Date.now();
    if (cachedPayload && now < cacheExpiresAt) {
      return NextResponse.json(cachedPayload, {
        headers: { "Cache-Control": "private, max-age=60" },
      });
    }

    const pool = getDbPool();
    const result = await pool.query(
      `SELECT part_type, size_spec, color, stud_size, material_description, sap_code, is_active
       FROM sap_map
       WHERE is_active = TRUE
       ORDER BY id ASC`
    );

    const columns = result.fields.map((f) => f.name);
    const items = result.rows.map((r) => ({
      part_type: r.part_type,
      size_spec: r.size_spec,
      color: r.color,
      colorHex: COLOR_HEX_MAP[String(r.color || "").toUpperCase()] || "#E2E8F0",
      stud_size: r.stud_size || "Standard Spec",
      material_description: r.material_description,
      sap_code: r.sap_code,
      is_active: r.is_active ? "Active" : "Pending Review",
    }));

    cachedPayload = { columns, items };
    cacheExpiresAt = now + CACHE_TTL_MS;

    return NextResponse.json(cachedPayload, {
      headers: { "Cache-Control": "private, max-age=60" },
    });
  } catch (err) {
    console.error("Failed to fetch sap_map:", err);
    return NextResponse.json({ error: "Database connection failed" }, { status: 500 });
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
    const partType = String(body.partType || "").trim().slice(0, 16);
    const sizeSpec = String(body.sizeClass || body.sizeSpec || "").trim().slice(0, 16);
    const color = String(body.color || "").trim().slice(0, 12);
    const studSize = body.studSize ? String(body.studSize).trim().slice(0, 12) : null;
    const materialDescription = String(body.description || "").trim();
    const sapCode = String(body.sapCode || "").trim().slice(0, 10);

    if (!partType || !sizeSpec || !color || !materialDescription || !sapCode) {
      return NextResponse.json({ error: "partType, sizeSpec, color, description, and sapCode are required" }, { status: 400 });
    }

    const pool = getDbPool();
    const { rows } = await pool.query(
      `INSERT INTO sap_map (part_type, size_spec, color, stud_size, material_description, sap_code)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, part_type, size_spec, color, stud_size, material_description, sap_code, is_active`,
      [partType, sizeSpec, color, studSize, materialDescription, sapCode]
    );

    cachedPayload = null;
    cacheExpiresAt = 0;

    const payload = { item: rows[0] };
    setIdempotentResponse(idemKey, 201, payload);
    return NextResponse.json(payload, { status: 201 });
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr?.code === "23505") {
      const conflict = { error: "SAP mapping or sap_code already exists" };
      setIdempotentResponse(idemKey, 409, conflict);
      return NextResponse.json(conflict, { status: 409 });
    }
    console.error("Failed to create sap_map:", err);
    return NextResponse.json({ error: "Failed to create SAP mapping" }, { status: 500 });
  }
}
