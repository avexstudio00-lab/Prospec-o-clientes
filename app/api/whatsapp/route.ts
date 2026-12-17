import { NextResponse } from "next/server";
import { dbAtivo, leadsAguardando, marcarResponderam } from "@/lib/db";

/**
 * Rota usada pela extensão do Chrome no WhatsApp Web.
 * Não passa pela senha do app (middleware); exige o token WHATSAPP_EXT_TOKEN.
 *  GET  → chaves (DDD + 8 dígitos) dos leads "Contatado" que aguardam resposta
 *  POST { respostas: ["11987654321", ...] } → marca esses leads como "Respondeu"
 * A extensão nunca envia o texto das conversas, só as chaves dos números que responderam.
 */
export const runtime = "nodejs";

function autorizado(req: Request) {
  const token = process.env.WHATSAPP_EXT_TOKEN;
  if (!token || token.length < 16) return false;
  return req.headers.get("authorization") === `Bearer ${token}`;
}

export async function GET(req: Request) {
  if (!autorizado(req)) return NextResponse.json({ error: "Token inválido" }, { status: 401 });
  if (!dbAtivo()) return NextResponse.json({ error: "Banco não configurado" }, { status: 501 });
  try {
    return NextResponse.json({ aguardando: await leadsAguardando() });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

export async function POST(req: Request) {
  if (!autorizado(req)) return NextResponse.json({ error: "Token inválido" }, { status: 401 });
  if (!dbAtivo()) return NextResponse.json({ error: "Banco não configurado" }, { status: 501 });
  const { respostas } = await req.json().catch(() => ({}));
  if (!Array.isArray(respostas)) return NextResponse.json({ error: "Envie { respostas: [...] }" }, { status: 400 });
  try {
    const marcados = await marcarResponderam(respostas.map(String).slice(0, 500));
    return NextResponse.json({ marcados });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
