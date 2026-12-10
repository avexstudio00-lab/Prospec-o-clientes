import { NextResponse } from "next/server";
import { classifySite, parsePhone, scoreLead } from "@/lib/scoring";
import type { Lead } from "@/lib/types";

export const runtime = "nodejs";

const FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.nationalPhoneNumber",
  "places.internationalPhoneNumber",
  "places.websiteUri",
  "places.rating",
  "places.userRatingCount",
  "places.googleMapsUri",
  "places.businessStatus",
  "places.primaryTypeDisplayName",
  "nextPageToken",
].join(",");

type Place = {
  id: string;
  displayName?: { text: string };
  formattedAddress?: string;
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  websiteUri?: string;
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
  businessStatus?: string;
  primaryTypeDisplayName?: { text: string };
};

function toLead(p: Place, segmento: string, cidade: string): Lead {
  const { whatsapp, celular } = parsePhone(p.internationalPhoneNumber, p.nationalPhoneNumber);
  const siteStatus = classifySite(p.websiteUri);
  const base = {
    id: p.id,
    nome: p.displayName?.text ?? "Sem nome",
    segmento,
    cidade,
    endereco: p.formattedAddress ?? "",
    telefone: p.nationalPhoneNumber ?? "",
    whatsapp,
    celular,
    site: p.websiteUri ?? null,
    siteStatus,
    nota: p.rating ?? null,
    avaliacoes: p.userRatingCount ?? 0,
    mapsUrl: p.googleMapsUri ?? null,
    categoria: p.primaryTypeDisplayName?.text ?? "",
    score: 0,
  };
  base.score = scoreLead(base);
  return base;
}

function demoLeads(segmento: string, cidade: string): Lead[] {
  const nomes = ["Bella", "Central", "Prime", "Vila", "Espaço", "Studio", "Casa", "Top", "Nova", "Real", "Dona", "Mestre"];
  const sites: (string | undefined)[] = [undefined, undefined, "https://instagram.com/exemplo", undefined, "https://exemplo.com.br", undefined, "https://linktr.ee/exemplo", undefined, undefined, "https://exemplo2.com.br", undefined, undefined];
  return nomes.map((n, i) =>
    toLead(
      {
        id: `demo-${i}-${segmento}-${cidade}`,
        displayName: { text: `${n} ${segmento}` },
        formattedAddress: `Rua Exemplo, ${100 + i * 37} - Centro, ${cidade}`,
        nationalPhoneNumber: i % 4 === 3 ? `(11) 4${(i % 9) + 1}12-34${i % 10}0` : `(11) 9${(i % 9) + 1}876-54${i % 10}${i % 10}`,
        internationalPhoneNumber: i % 4 === 3 ? `+55 11 4${(i % 9) + 1}12-34${i % 10}0` : `+55 11 9${(i % 9) + 1}876-54${i % 10}${i % 10}`,
        websiteUri: sites[i],
        rating: [4.8, 4.6, 4.9, 3.9, 4.7, 4.5, 4.2, 5, 4.4, 4.1, 4.9, 4.3][i],
        userRatingCount: [212, 87, 34, 9, 150, 61, 18, 4, 129, 40, 301, 22][i],
        businessStatus: "OPERATIONAL",
        primaryTypeDisplayName: { text: segmento },
      },
      segmento,
      cidade,
    ),
  );
}

export async function POST(req: Request) {
  const { segmento = "", cidade = "", paginas = 3 } = await req.json().catch(() => ({}));
  if (!segmento.trim() || !cidade.trim()) {
    return NextResponse.json({ error: "Informe segmento e cidade." }, { status: 400 });
  }

  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) {
    return NextResponse.json({ demo: true, leads: demoLeads(segmento.trim(), cidade.trim()) });
  }

  const leads: Lead[] = [];
  let pageToken: string | undefined;
  const maxPages = Math.min(Math.max(Number(paginas) || 1, 1), 3); // Google devolve até 60 (3 × 20)

  for (let i = 0; i < maxPages; i++) {
    const body: Record<string, unknown> = {
      textQuery: `${segmento} em ${cidade}`,
      languageCode: "pt-BR",
      regionCode: "BR",
      pageSize: 20,
    };
    if (pageToken) body.pageToken = pageToken;

    const r = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask": FIELD_MASK,
      },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    const data = await r.json();
    if (!r.ok) {
      const msg = data?.error?.message ?? `Erro ${r.status} do Google`;
      if (leads.length) break; // devolve o que já veio
      return NextResponse.json({ error: msg }, { status: 502 });
    }
    for (const p of (data.places ?? []) as Place[]) {
      if (p.businessStatus && p.businessStatus !== "OPERATIONAL") continue;
      leads.push(toLead(p, segmento.trim(), cidade.trim()));
    }
    pageToken = data.nextPageToken;
    if (!pageToken) break;
  }

  return NextResponse.json({ demo: false, leads });
}
