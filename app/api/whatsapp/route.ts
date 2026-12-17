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

function verificar(req: Request): string | null {
  const token = (process.env.WHATSAPP_EXT_TOKEN ?? "").trim();
  if (!token) return "O servidor ainda não tem o WHATSAPP_EXT_TOKEN. Crie a variável na Vercel (Production) e faça o Redeploy — ou o endereço na extensão é de uma publicação antiga.";
  if (token.length < 16) return "O WHATSAPP_EXT_TOKEN da Vercel está curto demais. Gere um na extensão e cole de novo.";
  const enviado = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!enviado) return "A extensão não enviou token. Cole o token no campo da extensão.";
  if (enviado !== token) return `Token diferente do da Vercel (extensão termina em …${enviado.slice(-4)}, Vercel termina em …${token.slice(-4)}).`;
  return null;
}

export async function GET(req: Request) {
  const problema = verificar(req);
  if (problema) return NextResponse.json({ error: problema }, { status: 401 });
  if (!dbAtivo()) return NextResponse.json({ error: "Banco não configurado" }, { status: 501 });
  try {
    return NextResponse.json({ aguardando: await leadsAguardando() });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

export async function POST(req: Request) {
  const problema = verificar(req);
  if (problema) return NextResponse.json({ error: problema }, { status: 401 });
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
