import { NextResponse } from "next/server";
import { apagarLead, dbAtivo, listarLeads, salvarLeads } from "@/lib/db";
import type { SavedLead } from "@/lib/types";

export const runtime = "nodejs";

const semBanco = () => NextResponse.json({ banco: false }, { status: 501 });

export async function GET() {
  if (!dbAtivo()) return semBanco();
  try {
    return NextResponse.json({ banco: true, leads: await listarLeads() });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

export async function POST(req: Request) {
  if (!dbAtivo()) return semBanco();
  const { leads } = (await req.json().catch(() => ({}))) as { leads?: SavedLead[] };
  if (!Array.isArray(leads)) return NextResponse.json({ error: "Envie { leads: [...] }" }, { status: 400 });
  try {
    for (let i = 0; i < leads.length; i += 200) await salvarLeads(leads.slice(i, i + 200));
    return NextResponse.json({ ok: true, salvos: leads.length });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

export async function DELETE(req: Request) {
  if (!dbAtivo()) return semBanco();
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Falta o id" }, { status: 400 });
  try {
    await apagarLead(id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
