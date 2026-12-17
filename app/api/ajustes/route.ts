import { NextResponse } from "next/server";
import { dbAtivo, gravarAjuste, lerAjustes } from "@/lib/db";

export const runtime = "nodejs";
const PERMITIDOS = ["templates", "meuNome"];

export async function GET() {
  if (!dbAtivo()) return NextResponse.json({ banco: false }, { status: 501 });
  try {
    return NextResponse.json({ banco: true, ajustes: await lerAjustes() });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

export async function PUT(req: Request) {
  if (!dbAtivo()) return NextResponse.json({ banco: false }, { status: 501 });
  const { chave, valor } = await req.json().catch(() => ({}));
  if (!PERMITIDOS.includes(chave)) return NextResponse.json({ error: "Ajuste desconhecido" }, { status: 400 });
  try {
    await gravarAjuste(chave, valor);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
