import type { SavedLead } from "./types";

/**
 * Acesso ao Supabase pelo servidor (REST do PostgREST, sem biblioteca extra).
 * Variáveis: SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY. Sem elas, o app segue
 * guardando os leads só no navegador.
 */
export function dbAtivo() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

async function rest(path: string, init: RequestInit & { prefer?: string } = {}) {
  const url = `${process.env.SUPABASE_URL!.replace(/\/$/, "")}/rest/v1/${path}`;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const r = await fetch(url, {
    ...init,
    cache: "no-store",
    headers: {
      apikey: key,
      // chave antiga (JWT "eyJ…") vai também no Authorization; a nova (sb_secret_…) só no apikey
      ...(key.startsWith("eyJ") ? { Authorization: `Bearer ${key}` } : {}),
      "Content-Type": "application/json",
      ...(init.prefer ? { Prefer: init.prefer } : {}),
      ...(init.headers ?? {}),
    },
  });
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${(await r.text()).slice(0, 300)}`);
  const txt = await r.text();
  return txt ? JSON.parse(txt) : null;
}

/** DDD + 8 últimos dígitos: casa o número mesmo com/sem o 9 extra e com/sem 55. */
export function waChave(telefone: string | null | undefined) {
  let d = (telefone ?? "").replace(/\D/g, "");
  if (d.startsWith("55") && d.length >= 12) d = d.slice(2);
  if (d.length < 10) return null;
  return d.slice(0, 2) + d.slice(-8);
}

type Row = {
  id: string;
  dados: Record<string, unknown>;
  status: string;
  notas: string;
  whatsapp: string | null;
  wa_chave: string | null;
  salvo_em: string;
  contatado_em: string | null;
  respondeu_em: string | null;
  follow_up_em: string | null;
  mensagens_enviadas: number;
};

const CAMPOS_PROPRIOS = ["status", "notas", "salvoEm", "contatadoEm", "respondeuEm", "followUpEm", "mensagensEnviadas"];

function paraRow(l: SavedLead): Row {
  const dados: Record<string, unknown> = { ...l };
  for (const k of CAMPOS_PROPRIOS) delete dados[k];
  return {
    id: l.id,
    dados,
    status: l.status,
    notas: l.notas ?? "",
    whatsapp: l.whatsapp,
    wa_chave: waChave(l.whatsapp ?? l.telefone),
    salvo_em: l.salvoEm,
    contatado_em: l.contatadoEm,
    respondeu_em: l.respondeuEm ?? null,
    follow_up_em: l.followUpEm,
    mensagens_enviadas: l.mensagensEnviadas ?? 0,
  };
}

function deRow(r: Row): SavedLead {
  return {
    ...(r.dados as unknown as SavedLead),
    id: r.id,
    status: r.status as SavedLead["status"],
    notas: r.notas,
    salvoEm: r.salvo_em,
    contatadoEm: r.contatado_em,
    respondeuEm: r.respondeu_em,
    followUpEm: r.follow_up_em,
    mensagensEnviadas: r.mensagens_enviadas,
  };
}

export async function listarLeads(): Promise<SavedLead[]> {
  const rows: Row[] = await rest("leads?select=*&order=salvo_em.desc");
  return rows.map(deRow);
}

export async function salvarLeads(leads: SavedLead[]) {
  if (!leads.length) return;
  const rows = leads.map((l) => ({ ...paraRow(l), updated_at: new Date().toISOString() }));
  await rest("leads?on_conflict=id", { method: "POST", body: JSON.stringify(rows), prefer: "resolution=merge-duplicates,return=minimal" });
}

export async function apagarLead(id: string) {
  await rest(`leads?id=eq.${encodeURIComponent(id)}`, { method: "DELETE", prefer: "return=minimal" });
}

/** Leads aguardando resposta, para a extensão do WhatsApp comparar. */
export async function leadsAguardando(): Promise<{ id: string; nome: string; chave: string }[]> {
  const rows: Pick<Row, "id" | "dados" | "wa_chave">[] = await rest("leads?select=id,dados,wa_chave&status=eq.Contatado&wa_chave=not.is.null");
  return rows.map((r) => ({ id: r.id, nome: String((r.dados as { nome?: string }).nome ?? ""), chave: r.wa_chave! }));
}

/** Marca como "Respondeu" os leads Contatado cujas chaves de WhatsApp vieram da extensão. */
export async function marcarResponderam(chaves: string[]) {
  const limpas = [...new Set(chaves.filter((c) => /^\d{10}$/.test(c)))];
  if (!limpas.length) return [] as string[];
  const rows: Pick<Row, "id" | "dados">[] = await rest(
    `leads?status=eq.Contatado&wa_chave=in.(${limpas.join(",")})&select=id,dados`,
    {
      method: "PATCH",
      body: JSON.stringify({ status: "Respondeu", respondeu_em: new Date().toISOString(), follow_up_em: null, updated_at: new Date().toISOString() }),
      prefer: "return=representation",
    },
  );
  return rows.map((r) => String((r.dados as { nome?: string }).nome ?? r.id));
}

// ---- buscas (memória) ----
export function chaveBusca(segmento: string, cidade: string, paginas: number) {
  const n = (s: string) => s.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ");
  return `${n(segmento)}|${n(cidade)}|${paginas}`;
}

export async function lerBusca(chave: string) {
  const rows = await rest(`buscas?chave=eq.${encodeURIComponent(chave)}&select=*`);
  return (rows?.[0] ?? null) as null | { leads: unknown[]; provedor: string; criado_em: string };
}

export async function gravarBusca(b: { chave: string; segmento: string; cidade: string; paginas: number; provedor: string; leads: unknown[] }) {
  await rest("buscas?on_conflict=chave", {
    method: "POST",
    body: JSON.stringify({ ...b, criado_em: new Date().toISOString() }),
    prefer: "resolution=merge-duplicates,return=minimal",
  });
}

// ---- ajustes ----
export async function lerAjustes(): Promise<Record<string, unknown>> {
  const rows: { chave: string; valor: unknown }[] = await rest("ajustes?select=chave,valor");
  return Object.fromEntries(rows.map((r) => [r.chave, r.valor]));
}

export async function gravarAjuste(chave: string, valor: unknown) {
  await rest("ajustes?on_conflict=chave", {
    method: "POST",
    body: JSON.stringify({ chave, valor, updated_at: new Date().toISOString() }),
    prefer: "resolution=merge-duplicates,return=minimal",
  });
}
