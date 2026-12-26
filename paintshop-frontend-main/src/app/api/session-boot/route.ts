import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const g = globalThis as typeof globalThis & {
  __paintshopServerBootId?: string;
};

if (!g.__paintshopServerBootId) {
  g.__paintshopServerBootId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function GET() {
  return NextResponse.json(
    { bootId: g.__paintshopServerBootId },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
