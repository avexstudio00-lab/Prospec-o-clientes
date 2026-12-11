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

  const auditoria = await auditarSite(url, { pagespeedKey: process.env.PAGESPEED_API_KEY || process.env.GOOGLE_PLACES_API_KEY });
  return NextResponse.json({ auditoria });
}

