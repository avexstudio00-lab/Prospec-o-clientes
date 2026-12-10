import { NextResponse } from "next/server";
import { auditarSite } from "@/lib/audit";

export const runtime = "nodejs";
export const maxDuration = 60;

function bloqueado(url: string) {
  if (process.env.ALLOW_LOCAL_AUDIT === "1") return false;
  try {
    const h = new URL(/^https?:/i.test(url) ? url : "https://" + url).hostname;
    return /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[?::1)/.test(h) || h.endsWith(".internal");
  } catch {
    return true;
  }
}

export async function POST(req: Request) {
  const { url } = await req.json().catch(() => ({}));
  if (!url || typeof url !== "string") return NextResponse.json({ error: "Informe a URL." }, { status: 400 });
  if (bloqueado(url)) return NextResponse.json({ error: "Endereço não permitido." }, { status: 400 });

  if (/exemplo\d*\.com\.br/.test(url)) return NextResponse.json({ auditoria: demoAudit(url) });
  const auditoria = await auditarSite(url, { pagespeedKey: process.env.GOOGLE_PLACES_API_KEY });
  return NextResponse.json({ auditoria });
}

function demoAudit(url: string) {
  return {
    url, nota: 26, pagespeed: 34, tempoMs: 5200, verificadoEm: new Date().toISOString(),
    problemas: [
      { id: "https", gravidade: "critico", titulo: "Sem HTTPS", msg: "o navegador mostra o aviso de \"Não seguro\" no site" },
      { id: "mobile", gravidade: "critico", titulo: "Não adaptado ao celular (sem viewport)", msg: "o site não se adapta ao celular, que é por onde a maioria dos clientes acessa" },
      { id: "whats", gravidade: "medio", titulo: "Sem botão de WhatsApp", msg: "não tem um botão de WhatsApp pro cliente chamar direto do site" },
      { id: "ano", gravidade: "baixo", titulo: "Rodapé desatualizado (© 2019)", msg: "o rodapé ainda está com © 2019, passando impressão de site abandonado" },
    ],
  };
}
