import { NextRequest, NextResponse } from "next/server";
import { getDbPool } from "@/lib/db";

const ROOT_ADMIN_EMAIL = "software.2040@pgel.in";

export async function GET() {
  try {
    const pool = getDbPool();
    const { rows } = await pool.query(
      `SELECT id, full_name, email, role, phone, created_at
       FROM users
       ORDER BY id ASC`
    );

    const users = rows.map((r) => ({
      id: String(r.id),
      name: r.full_name || String(r.email || "").split("@")[0],
      email: r.email,
      phone: r.phone ? `+91 ${String(r.phone).slice(0, 5)} ${String(r.phone).slice(5)}` : undefined,
      role: r.role,
      createdAt: r.created_at,
    }));

    return NextResponse.json({ users });
  } catch (err) {
    console.error("Failed to fetch users:", err);
    return NextResponse.json({ error: "Database connection failed" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const rawPhone = String(body.phone || "").replace(/\D/g, "").slice(-10);
    const fullName = String(body.name || "").trim() || email.split("@")[0];
    const role = ["admin", "write", "read"].includes(body.role) ? body.role : "read";

    if (!email) {
      return NextResponse.json({ error: "Email is required" }, { status: 400 });
    }

    const pool = getDbPool();
    const { rows } = await pool.query(
      `INSERT INTO users (full_name, email, role, phone)
       VALUES ($1, $2, $3, $4)
       RETURNING id, full_name, email, role, phone, created_at`,
      [fullName, email, role, rawPhone || null]
    );

    const r = rows[0];
    return NextResponse.json({
      user: {
        id: String(r.id),
        name: r.full_name,
        email: r.email,
        phone: r.phone ? `+91 ${String(r.phone).slice(0, 5)} ${String(r.phone).slice(5)}` : undefined,
        role: r.role,
        createdAt: r.created_at,
      },
    });
  } catch (err) {
    console.error("Failed to create user:", err);
    return NextResponse.json({ error: "Failed to create user" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const id = Number(body.id);
    const email = String(body.email || "").trim().toLowerCase();
    const rawPhone = String(body.phone || "").replace(/\D/g, "").slice(-10);
    const fullName = String(body.name || "").trim();
    const role =
      email === ROOT_ADMIN_EMAIL
        ? "admin"
        : ["admin", "write", "read"].includes(body.role)
        ? body.role
        : "read";

    const pool = getDbPool();
    const { rows } = await pool.query(
      `UPDATE users
       SET full_name = COALESCE(NULLIF($1, ''), full_name),
           email = COALESCE(NULLIF($2, ''), email),
           phone = $3,
           role = $4,
           updated_at = now()
       WHERE id = $5
       RETURNING id, full_name, email, role, phone, created_at`,
      [fullName, email, rawPhone || null, role, id]
    );

    if (rows.length === 0) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const r = rows[0];
    return NextResponse.json({
      user: {
        id: String(r.id),
        name: r.full_name,
        email: r.email,
        phone: r.phone ? `+91 ${String(r.phone).slice(0, 5)} ${String(r.phone).slice(5)}` : undefined,
        role: r.role,
        createdAt: r.created_at,
      },
    });
  } catch (err) {
    console.error("Failed to update user:", err);
    return NextResponse.json({ error: "Failed to update user" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = Number(req.nextUrl.searchParams.get("id"));
    if (!id) {
      return NextResponse.json({ error: "Missing user id" }, { status: 400 });
    }
    const pool = getDbPool();
    await pool.query(
      `DELETE FROM users WHERE id = $1 AND LOWER(email) <> $2`,
      [id, ROOT_ADMIN_EMAIL]
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Failed to delete user:", err);
    return NextResponse.json({ error: "Failed to delete user" }, { status: 500 });
  }
}
