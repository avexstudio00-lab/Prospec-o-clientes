import type { Lead, SiteStatus } from "./types";

const SOCIAL = [
  "instagram.com",
  "facebook.com",
  "fb.com",
  "linktr.ee",
  "linktree",
  "wa.me",
  "whatsapp.com",
  "api.whatsapp",
  "tiktok.com",
  "beacons.ai",
  "bio.link",
  "linkbio",
  "ifood.com",
  "goo.gl",
  "g.page",
  "business.site", // sites antigos do Google Meu Negócio (descontinuados)
  "instagr.am",
  "threads.net",
  "youtube.com",
  "wa.link",
  "bit.ly",
  "tinyurl.com",
  "cutt.ly",
  "encurtador",
  "lnk.bio",
  "linkr.bio",
  "taplink",
  "msha.ke",
  "solo.to",
  "campsite.bio",
  "allmylinks",
  "carrd.co",
];

export function classifySite(url: string | null | undefined): SiteStatus {
  if (!url) return "sem_site";
  const u = url.toLowerCase();
  return SOCIAL.some((s) => u.includes(s)) ? "so_rede_social" : "tem_site";
}

/** Converte telefone BR para dígitos do wa.me e detecta se é celular. */
export function parsePhone(intl: string | undefined, national: string | undefined) {
  let digits = (intl || national || "").replace(/\D/g, "");
  if (!digits) return { whatsapp: null, celular: false };
  if (digits.startsWith("0")) digits = digits.replace(/^0+/, "");
  if (!digits.startsWith("55")) digits = "55" + digits;
  const local = digits.slice(4); // depois do 55 + DDD
  const celular = local.length === 9 && local.startsWith("9");
  return { whatsapp: digits.length >= 12 ? digits : null, celular };
}

/**
 * Score 0–100 de "chance de fechar":
 * negócio ativo, sem site, com movimento (avaliações) e com celular = lead quente.
 */
export function scoreLead(l: Pick<Lead, "siteStatus" | "avaliacoes" | "nota" | "celular" | "auditoria">) {
  let s = 0;
  if (l.siteStatus === "sem_site") s += 45;
  else if (l.siteStatus === "so_rede_social") s += 38;
  // tem site: quanto pior o site, maior a oportunidade de vender a reforma
  else if (l.auditoria) s += Math.round((100 - l.auditoria.nota) * 0.45);
  // movimento: até 30 pts (log das avaliações; 100+ avaliações ≈ máximo)
  s += Math.min(30, Math.round(Math.log10(1 + l.avaliacoes) * 15));
  if (l.nota !== null && l.nota >= 4.3) s += 10;
  else if (l.nota !== null && l.nota >= 4) s += 5;
  if (l.celular) s += 15;
  return Math.min(100, s);
}
