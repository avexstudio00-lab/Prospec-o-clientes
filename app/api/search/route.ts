import { NextResponse } from "next/server";
import { classifySite, parsePhone, scoreLead } from "@/lib/scoring";
import type { Lead } from "@/lib/types";
import { chaveBusca, dbAtivo, gravarBusca, lerBusca } from "@/lib/db";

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

type SerpPlace = {
  title?: string;
  place_id?: string;
  data_id?: string;
  rating?: number;
  reviews?: number;
  type?: string;
  address?: string;
  phone?: string;
  website?: string;
  open_state?: string;
};

function serpToLead(p: SerpPlace, segmento: string, cidade: string): Lead {
  const { whatsapp, celular } = parsePhone(undefined, p.phone);
  const site = p.website ?? null;
  const base: Lead = {
    id: p.place_id || p.data_id || `${p.title}-${p.address}`,
    nome: p.title ?? "Sem nome",
    segmento,
    cidade,
    endereco: p.address ?? "",
    telefone: p.phone ?? "",
    whatsapp,
    celular,
    site,
    siteStatus: classifySite(site),
    nota: p.rating ?? null,
    avaliacoes: p.reviews ?? 0,
    mapsUrl: p.place_id ? `https://www.google.com/maps/place/?q=place_id:${p.place_id}` : null,
    categoria: p.type ?? "",
    score: 0,
  };
  base.score = scoreLead(base);
  return base;
}

/** SerpApi (plano grátis: 250 buscas/mês, sem cartão). Cada página de 20 resultados = 1 busca. */
async function buscarSerpApi(key: string, segmento: string, cidade: string, maxPages: number) {
  const leads: Lead[] = [];
  let requisicoes = 0;
  const params = new URLSearchParams({
    engine: "google_maps",
    type: "search",
    q: `${segmento} em ${cidade}`,
    hl: "pt-br",
    gl: "br",
    api_key: key,
  });
  let url: string | null = `${process.env.SERPAPI_BASE_URL || "https://serpapi.com"}/search.json?${params}`;

  for (let i = 0; i < maxPages && url; i++) {
    const r: Response = await fetch(url, { cache: "no-store" });
    requisicoes++;
    const data = await r.json().catch(() => ({}));
    if (!r.ok || data.error) {
      const msg = data.error ?? `Erro ${r.status} da SerpApi`;
      if (leads.length || /hasn't returned any results/i.test(msg)) break;
      return { error: msg, leads, requisicoes };
    }
    for (const p of (data.local_results ?? []) as SerpPlace[]) {
      if (p.open_state && /permanentemente|permanently|temporariamente|temporarily/i.test(p.open_state)) continue;
      leads.push(serpToLead(p, segmento, cidade));
    }
    const next: string | undefined = data.serpapi_pagination?.next;
    url = next ? `${next}${next.includes("?") ? "&" : "?"}api_key=${key}` : null;
  }
  return { leads, requisicoes };
}

export async function POST(req: Request) {
  const { segmento = "", cidade = "", paginas = 1, atualizar = false } = await req.json().catch(() => ({}));
  if (!segmento.trim() || !cidade.trim()) {
    return NextResponse.json({ error: "Informe segmento e cidade." }, { status: 400 });
  }
  const maxPages = Math.min(Math.max(Number(paginas) || 1, 1), 3); // até 60 resultados (3 × 20)

  // memória das buscas: a mesma busca não gasta cota de novo (a não ser que peça para atualizar)
  const chave = chaveBusca(segmento, cidade, maxPages);
  if (dbAtivo() && !atualizar) {
    const salva = await lerBusca(chave).catch(() => null);
    if (salva) return NextResponse.json({ leads: salva.leads, requisicoes: 0, cache: true, buscadoEm: salva.criado_em, provedor: salva.provedor });
  }
  const resp = await buscar(segmento, cidade, maxPages);
  if (dbAtivo() && resp.status === 200) {
    const corpo = await resp.clone().json();
    if (corpo.leads?.length) {
      await gravarBusca({ chave, segmento: segmento.trim(), cidade: cidade.trim(), paginas: maxPages, provedor: corpo.provedor ?? "", leads: corpo.leads }).catch(() => null);
    }
  }
  return resp;
}

async function buscar(segmento: string, cidade: string, maxPages: number): Promise<NextResponse> {

  // 1º opção: SerpApi (grátis, sem cartão)
  const serpKey = process.env.SERPAPI_KEY;
  if (serpKey) {
    const r = await buscarSerpApi(serpKey, segmento.trim(), cidade.trim(), maxPages);
    const extra = { requisicoes: r.requisicoes, provedor: "SerpApi", cota: 250 };
    if ("error" in r && r.error) return NextResponse.json({ error: r.error, ...extra }, { status: 502 });
    return NextResponse.json({ leads: dedupe(r.leads), ...extra });
  }

  // 2º opção: Google Places API (exige faturamento ativo no Google Cloud)
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) {
    return NextResponse.json(
      { error: "Falta configurar a chave de busca na Vercel: SERPAPI_KEY (grátis) ou GOOGLE_PLACES_API_KEY." },
      { status: 500 },
    );
  }

  const leads: Lead[] = [];
  let pageToken: string | undefined;
  let requisicoes = 0;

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
    requisicoes++;
    const data = await r.json();
    if (!r.ok) {
      const msg = data?.error?.message ?? `Erro ${r.status} do Google`;
      if (leads.length) break; // devolve o que já veio
      return NextResponse.json({ error: msg, requisicoes, provedor: "Google", cota: 1000 }, { status: 502 });
    }
    for (const p of (data.places ?? []) as Place[]) {
      if (p.businessStatus && p.businessStatus !== "OPERATIONAL") continue;
      leads.push(toLead(p, segmento.trim(), cidade.trim()));
    }
    pageToken = data.nextPageToken;
    if (!pageToken) break;
  }

  return NextResponse.json({ leads: dedupe(leads), requisicoes, provedor: "Google", cota: 1000 });
}

function dedupe(leads: Lead[]) {
  const seen = new Set<string>();
  return leads.filter((l) => (seen.has(l.id) ? false : (seen.add(l.id), true)));
}
