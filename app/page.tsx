"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Auditoria, Lead, SavedLead, Status, Template } from "@/lib/types";
import { STATUSES } from "@/lib/types";
import { DEFAULT_TEMPLATES, fillTemplate, suggestTemplate } from "@/lib/templates";
import { classifySite, scoreLead } from "@/lib/scoring";

type Tab = "prospeccao" | "leads" | "mensagens";

const SEGMENTOS = [
  "Barbearia", "Salão de beleza", "Clínica de estética", "Podologia", "Pet shop",
  "Oficina mecânica", "Restaurante", "Pizzaria", "Academia", "Estúdio de pilates",
  "Dentista", "Advogado", "Contabilidade", "Imobiliária", "Estacionamento", "Loja de roupas",
];

function load<T>(k: string, fallback: T): T {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function save(k: string, v: unknown) {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch {}
}
const today = () => new Date().toISOString().slice(0, 10);
const addDays = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

function siteBadge(l: Lead) {
  if (l.siteStatus === "sem_site") return <span className="badge hot">Sem site</span>;
  if (l.siteStatus === "so_rede_social") return <span className="badge warm" title={l.redireciona ? `${l.site} → ${l.redireciona}` : l.site ?? ""}>Só rede social{l.redireciona ? " (redireciona)" : ""}</span>;
  return <a className="badge cold" href={l.site!} target="_blank" rel="noreferrer">Tem site ↗</a>;
}
function scoreBadge(s: number) {
  const cls = s >= 75 ? "hot" : s >= 55 ? "warm" : "cold";
  return <span className={`score ${cls}`}>{s}</span>;
}

export default function Page() {
  const [tab, setTab] = useState<Tab>("prospeccao");
  const [ready, setReady] = useState(false);

  // dados persistidos
  const [saved, setSaved] = useState<SavedLead[]>([]);
  const [templates, setTemplates] = useState<Template[]>(DEFAULT_TEMPLATES);
  const [meuNome, setMeuNome] = useState("");

  // banco (Supabase): quando configurado, os leads ficam na nuvem; senão, só neste navegador
  const [banco, setBanco] = useState<"carregando" | "nuvem" | "local" | "erro">("carregando");
  const espelho = useRef<Map<string, string>>(new Map()); // o que o servidor já tem (id → JSON)
  const pendente = useRef(false);

  function comTemplatesNovos(tpls: Template[]) {
    return [...tpls, ...DEFAULT_TEMPLATES.filter((d) => !tpls.some((t) => t.id === d.id))];
  }

  async function puxarDoServidor(primeira = false) {
    if (pendente.current) return;
    const r = await fetch("/api/leads").catch(() => null);
    if (!r || r.status === 501) { if (primeira) setBanco("local"); return false; }
    if (!r.ok) { setBanco("erro"); return false; }
    const { leads } = (await r.json()) as { leads: SavedLead[] };
    if (primeira) {
      // 1ª vez com banco: sobe o que estava salvo só neste navegador
      const locais = load<SavedLead[]>("avex.saved", []);
      const novos = locais.filter((l) => !leads.some((x) => x.id === l.id));
      if (novos.length) {
        await fetch("/api/leads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ leads: novos }) });
        leads.push(...novos);
      }
    }
    espelho.current = new Map(leads.map((l) => [l.id, JSON.stringify(l)]));
    setSaved(leads);
    setBanco("nuvem");
    return true;
  }

  useEffect(() => {
    (async () => {
      const tpls = load<Template[]>("avex.templates", DEFAULT_TEMPLATES);
      setTemplates(comTemplatesNovos(tpls));
      setMeuNome(load("avex.meuNome", "Matheus"));
      const temBanco = await puxarDoServidor(true);
      if (temBanco) {
        const a = await fetch("/api/ajustes").then((r) => (r.ok ? r.json() : null)).catch(() => null);
        if (a?.ajustes?.templates) setTemplates(comTemplatesNovos(a.ajustes.templates));
        if (a?.ajustes?.meuNome) setMeuNome(a.ajustes.meuNome);
      } else {
        setSaved(load("avex.saved", []));
      }
      setReady(true);
    })();
    // atualiza quando você volta para a aba (ex.: a extensão marcou respostas)
    const foco = () => { if (document.visibilityState === "visible") puxarDoServidor(); };
    document.addEventListener("visibilitychange", foco);
    const t = setInterval(() => { if (document.visibilityState === "visible") puxarDoServidor(); }, 60000);
    return () => { document.removeEventListener("visibilitychange", foco); clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // salva as mudanças: no navegador sempre; no banco, só o que mudou
  useEffect(() => {
    if (!ready) return;
    save("avex.saved", saved);
    if (banco !== "nuvem") return;
    const mudados = saved.filter((l) => espelho.current.get(l.id) !== JSON.stringify(l));
    const removidos = [...espelho.current.keys()].filter((id) => !saved.some((l) => l.id === id));
    if (!mudados.length && !removidos.length) return;
    pendente.current = true;
    const t = setTimeout(async () => {
      try {
        if (mudados.length) {
          const r = await fetch("/api/leads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ leads: mudados }) });
          if (r.ok) mudados.forEach((l) => espelho.current.set(l.id, JSON.stringify(l)));
          else setBanco("erro");
        }
        for (const id of removidos) {
          const r = await fetch(`/api/leads?id=${encodeURIComponent(id)}`, { method: "DELETE" });
          if (r.ok) espelho.current.delete(id);
        }
      } finally {
        pendente.current = false;
      }
    }, 700);
    return () => { clearTimeout(t); pendente.current = false; };
  }, [saved, ready, banco]);

  useEffect(() => {
    if (!ready) return;
    save("avex.templates", templates);
    if (banco !== "nuvem") return;
    const t = setTimeout(() => fetch("/api/ajustes", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chave: "templates", valor: templates }) }), 1000);
    return () => clearTimeout(t);
  }, [templates, ready, banco]);
  useEffect(() => {
    if (!ready) return;
    save("avex.meuNome", meuNome);
    if (banco !== "nuvem") return;
    const t = setTimeout(() => fetch("/api/ajustes", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chave: "meuNome", valor: meuNome }) }), 1000);
    return () => clearTimeout(t);
  }, [meuNome, ready, banco]);

  // busca
  const [segmento, setSegmento] = useState("");
  const [cidade, setCidade] = useState("");
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState("");
  const [results, setResults] = useState<Lead[]>([]);
  const [daMemoria, setDaMemoria] = useState<string | null>(null); // data da busca salva
  const [filtroSite, setFiltroSite] = useState<"oportunidades" | "sem_site" | "com_site" | "todos">("oportunidades");
  const [soCelular, setSoCelular] = useState(false);

  // contador de uso do Google (cota grátis: 1.000 requisições/mês; cada busca usa até 3)
  const [cota, setCota] = useState<{ provedor: string; total: number }>({ provedor: "SerpApi", total: 250 });
  const COTA = cota.total;
  const [paginas, setPaginas] = useState(1);
  useEffect(() => { const c = load("avex.cota", null as null | { provedor: string; total: number }); if (c) setCota(c); setPaginas(load("avex.paginas", 1)); }, []);
  const mesAtual = () => new Date().toISOString().slice(0, 7);
  const [uso, setUso] = useState<{ mes: string; req: number; buscas: number }>({ mes: "", req: 0, buscas: 0 });
  useEffect(() => {
    const u = load("avex.uso", { mes: mesAtual(), req: 0, buscas: 0 });
    setUso(u.mes === mesAtual() ? u : { mes: mesAtual(), req: 0, buscas: 0 });
  }, []);
  function registrarUso(req: number) {
    setUso((u) => {
      const base = u.mes === mesAtual() ? u : { mes: mesAtual(), req: 0, buscas: 0 };
      const n = { mes: base.mes, req: base.req + req, buscas: base.buscas + 1 };
      save("avex.uso", n);
      return n;
    });
  }

  async function buscar(e?: React.FormEvent, atualizar = false) {
    e?.preventDefault();
    if (uso.mes === mesAtual() && uso.req >= COTA) {
      setErro(`A cota grátis deste mês acabou (${COTA} buscas no ${cota.provedor}). As buscas voltam no próximo ciclo.`);
      return;
    }
    setErro(""); setLoading(true);
    try {
      const r = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ segmento, cidade, paginas, atualizar }),
      });
      const data = await r.json();
      if (data.requisicoes) registrarUso(data.requisicoes);
      if (data.provedor && data.cota) { const c = { provedor: data.provedor, total: data.cota }; setCota(c); save("avex.cota", c); }
      if (!r.ok) throw new Error(data.error || "Erro na busca");
      // se o lead já está salvo, mostra a versão salva (com inspeção e status)
      const salvos = new Map(saved.map((l) => [l.id, l] as const));
      setResults((data.leads as Lead[]).map((l) => salvos.get(l.id) ?? l));
      setDaMemoria(data.cache ? data.buscadoEm : null);
    } catch (err) {
      setErro((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const savedIds = useMemo(() => new Set(saved.map((s) => s.id)), [saved]);
  const filtered = useMemo(() => {
    return results
      .filter((l) =>
        filtroSite === "todos" ? true :
        filtroSite === "sem_site" ? l.siteStatus === "sem_site" :
        filtroSite === "com_site" ? l.siteStatus === "tem_site" :
        l.siteStatus !== "tem_site")
      .filter((l) => (soCelular ? l.celular : true))
      .sort((a, b) => b.score - a.score);
  }, [results, filtroSite, soCelular]);

  function salvar(l: Lead) {
    if (savedIds.has(l.id)) return;
    setSaved((s) => [
      { ...l, status: "Novo", notas: "", salvoEm: new Date().toISOString(), contatadoEm: null, followUpEm: null, mensagensEnviadas: 0 },
      ...s,
    ]);
  }
  function salvarTodos() { filtered.forEach(salvar); }
  function updateLead(id: string, patch: Partial<SavedLead>) {
    setSaved((s) => s.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  }
  function removeLead(id: string) {
    setSaved((s) => s.filter((l) => l.id !== id));
  }

  // inspeção de sites
  const [auditando, setAuditando] = useState<Set<string>>(new Set());
  const [abertos, setAbertos] = useState<Set<string>>(new Set());
  function aplicarAuditoria(id: string, auditoria: Auditoria) {
    const up = <T extends Lead>(l: T): T => {
      if (l.id !== id) return l;
      // o link do Google pode ser encurtado ou redirecionar para o Instagram: vale o destino final
      const destino = classifySite(auditoria.url);
      const siteStatus = destino === "so_rede_social" ? "so_rede_social" : l.siteStatus;
      const novo = { ...l, auditoria: siteStatus === "so_rede_social" ? null : auditoria, siteStatus, redireciona: destino === "so_rede_social" ? auditoria.url : undefined };
      return { ...novo, score: scoreLead(novo) };
    };
    setResults((r) => r.map(up));
    setSaved((s) => s.map(up));
  }
  async function auditar(l: Lead) {
    if (!l.site) return;
    setAuditando((a) => new Set(a).add(l.id));
    try {
      const r = await fetch("/api/audit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: l.site }) });
      const data = await r.json();
      if (r.ok) { aplicarAuditoria(l.id, data.auditoria); setAbertos((a) => new Set(a).add(l.id)); }
    } finally {
      setAuditando((a) => { const n = new Set(a); n.delete(l.id); return n; });
    }
  }
  async function auditarTodos() {
    const fila = results.filter((l) => l.siteStatus === "tem_site" && !l.auditoria);
    const worker = async () => { while (fila.length) await auditar(fila.shift()!); };
    await Promise.all([worker(), worker(), worker()]);
  }
  function toggle(id: string) {
    setAbertos((a) => { const n = new Set(a); n.has(id) ? n.delete(id) : n.add(id); return n; });
  }
  function siteCell(l: Lead) {
    if (l.siteStatus !== "tem_site") return siteBadge(l);
    const a = l.auditoria;
    return (
      <div>
        {siteBadge(l)}{" "}
        {auditando.has(l.id) ? <span className="muted small">inspecionando…</span> :
          a ? (
            <button className={`audit ${a.nota < 50 ? "hot" : a.nota < 80 ? "warm" : "ok"}`} onClick={() => toggle(l.id)}>
              Site {a.nota}/100 · {a.problemas.length} {a.problemas.length === 1 ? "falha" : "falhas"} {abertos.has(l.id) ? "▴" : "▾"}
            </button>
          ) : <button className="mini" onClick={() => auditar(l)}>Inspecionar</button>}
        {a && abertos.has(l.id) && (
          <ul className="falhas">
            {a.problemas.length === 0 && <li className="ok">Nenhuma falha encontrada 👍 — ofereça Google/relatório.</li>}
            {a.problemas.map((p) => <li key={p.id} className={p.gravidade}>{p.titulo}</li>)}
            {a.pagespeed !== null && a.pagespeed >= 50 && <li className="baixo">PageSpeed celular: {a.pagespeed}/100</li>}
          </ul>
        )}
      </div>
    );
  }

  // modal de mensagem
  const [msgLead, setMsgLead] = useState<Lead | null>(null);
  const [tplId, setTplId] = useState("");
  const [texto, setTexto] = useState("");
  function abrirMensagem(l: Lead, forceTpl?: string) {
    const id = forceTpl ?? suggestTemplate(l);
    setMsgLead(l); setTplId(id);
    const t = templates.find((t) => t.id === id) ?? templates[0];
    setTexto(fillTemplate(t.texto, l, meuNome));
  }
  function trocarTemplate(id: string) {
    setTplId(id);
    const t = templates.find((t) => t.id === id);
    if (t && msgLead) setTexto(fillTemplate(t.texto, msgLead, meuNome));
  }
  function enviarWhats() {
    if (!msgLead?.whatsapp) return;
    window.open(`https://wa.me/${msgLead.whatsapp}?text=${encodeURIComponent(texto)}`, "_blank");
    if (!savedIds.has(msgLead.id)) salvar(msgLead);
    const isFollow = tplId.startsWith("fu-");
    setSaved((s) =>
      s.map((x) =>
        x.id === msgLead.id
          ? {
              ...x,
              status: x.status === "Novo" ? "Contatado" : x.status,
              contatadoEm: x.contatadoEm ?? new Date().toISOString(),
              mensagensEnviadas: x.mensagensEnviadas + 1,
              followUpEm: isFollow && tplId === "fu-2" ? null : addDays(isFollow ? 3 : 2),
            }
          : x,
      ),
    );
    setMsgLead(null);
  }
  async function copiar() {
    await navigator.clipboard.writeText(texto);
  }

  // pipeline
  const [filtroStatus, setFiltroStatus] = useState<Status | "Todos" | "Follow-up hoje">("Todos");
  const stats = useMemo(() => {
    const contatados = saved.filter((l) => l.status !== "Novo").length;
    const responderam = saved.filter((l) => ["Respondeu", "Reunião", "Fechado"].includes(l.status)).length;
    const fechados = saved.filter((l) => l.status === "Fechado").length;
    const followHoje = saved.filter((l) => l.followUpEm && l.followUpEm <= today() && l.status === "Contatado").length;
    return { total: saved.length, contatados, responderam, fechados, followHoje,
      taxa: contatados ? Math.round((responderam / contatados) * 100) : 0 };
  }, [saved]);
  const leadsView = useMemo(() => {
    const due = (l: SavedLead) => (l.followUpEm && l.followUpEm <= today() && l.status === "Contatado" ? 1 : 0);
    const list =
      filtroStatus === "Todos" ? saved :
      filtroStatus === "Follow-up hoje" ? saved.filter((l) => due(l)) :
      saved.filter((l) => l.status === filtroStatus);
    return [...list].sort((a, b) => due(b) - due(a) || b.score - a.score);
  }, [saved, filtroStatus]);

  function exportCSV() {
    const cols: (keyof SavedLead)[] = ["nome", "segmento", "cidade", "telefone", "whatsapp", "siteStatus", "site", "nota", "avaliacoes", "score", "status", "followUpEm", "notas", "endereco", "mapsUrl"];
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = [cols.join(";"), ...saved.map((l) => cols.map((c) => esc(l[c])).join(";"))].join("\n");
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `avex-leads-${today()}.csv`;
    a.click();
  }

  const grupos = useMemo(() => {
    const g: Record<string, Template[]> = {};
    templates.forEach((t) => (g[t.oferta] ??= []).push(t));
    return g;
  }, [templates]);

  return (
    <div className="wrap">
      <header>
        <div className="brand"><span className="logo">A</span> Avex Leads
          <span className={`sync ${banco}`} title={banco === "nuvem" ? "Leads salvos no Supabase" : banco === "local" ? "Leads salvos só neste navegador" : banco === "erro" ? "Erro ao falar com o banco" : ""}>
            {banco === "nuvem" ? "● nuvem" : banco === "local" ? "● só neste navegador" : banco === "erro" ? "● erro no banco" : ""}
          </span>
        </div>
        <div className={`uso ${uso.req >= 900 ? "hot" : uso.req >= 700 ? "warm" : ""}`} title="Cada 20 resultados gastam 1 da cota. Contagem deste navegador.">
          {cota.provedor} este mês: <b>{uso.req}</b> / {COTA} grátis · restam {Math.max(0, COTA - uso.req)}
        </div>
        <nav>
          <button className={tab === "prospeccao" ? "on" : ""} onClick={() => setTab("prospeccao")}>Prospecção</button>
          <button className={tab === "leads" ? "on" : ""} onClick={() => setTab("leads")}>
            Meus leads {stats.followHoje > 0 && <span className="dot">{stats.followHoje}</span>}
          </button>
          <button className={tab === "mensagens" ? "on" : ""} onClick={() => setTab("mensagens")}>Mensagens</button>
        </nav>
      </header>

      {!meuNome && ready && (
        <div className="notice">
          Como você assina as mensagens?{" "}
          <input placeholder="Seu nome (ex: Lucas)" onKeyDown={(e) => { if (e.key === "Enter") setMeuNome((e.target as HTMLInputElement).value.trim()); }} onBlur={(e) => setMeuNome(e.target.value.trim())} />
        </div>
      )}

      {tab === "prospeccao" && (
        <section>
          <form className="search" onSubmit={buscar}>
            <div>
              <label>Segmento</label>
              <input list="segs" value={segmento} onChange={(e) => setSegmento(e.target.value)} placeholder="ex: Barbearia" required />
              <datalist id="segs">{SEGMENTOS.map((s) => <option key={s} value={s} />)}</datalist>
            </div>
            <div>
              <label>Cidade / bairro</label>
              <input value={cidade} onChange={(e) => setCidade(e.target.value)} placeholder="ex: Granja Viana, Cotia" required />
            </div>
            <div>
              <label>Resultados</label>
              <select value={paginas} onChange={(e) => { const v = Number(e.target.value); setPaginas(v); save("avex.paginas", v); }}>
                <option value={1}>20 (gasta 1)</option>
                <option value={2}>40 (gasta 2)</option>
                <option value={3}>60 (gasta 3)</option>
              </select>
            </div>
            <button className="primary" disabled={loading}>{loading ? "Buscando…" : "Buscar leads"}</button>
          </form>

          {erro && <div className="error">{erro}</div>}
          {daMemoria && results.length > 0 && (
            <div className="notice">
              Resultado salvo da busca de {new Date(daMemoria).toLocaleDateString("pt-BR")} — não gastou cota.{" "}
              <button className="mini" onClick={() => buscar(undefined, true)} disabled={loading}>Buscar de novo (gasta {paginas})</button>
            </div>
          )}

          {results.length > 0 && (
            <>
              <div className="toolbar">
                <div className="seg">
                  <button className={filtroSite === "oportunidades" ? "on" : ""} onClick={() => setFiltroSite("oportunidades")}>Oportunidades ({results.filter((l) => l.siteStatus !== "tem_site").length})</button>
                  <button className={filtroSite === "sem_site" ? "on" : ""} onClick={() => setFiltroSite("sem_site")}>Sem site ({results.filter((l) => l.siteStatus === "sem_site").length})</button>
                  <button className={filtroSite === "com_site" ? "on" : ""} onClick={() => setFiltroSite("com_site")}>Com site ({results.filter((l) => l.siteStatus === "tem_site").length})</button>
                  <button className={filtroSite === "todos" ? "on" : ""} onClick={() => setFiltroSite("todos")}>Todos ({results.length})</button>
                </div>
                <label className="check"><input type="checkbox" checked={soCelular} onChange={(e) => setSoCelular(e.target.checked)} /> Só celular (WhatsApp)</label>
                {results.some((l) => l.siteStatus === "tem_site" && !l.auditoria) && (
                  <button onClick={() => { setFiltroSite("com_site"); auditarTodos(); }} disabled={auditando.size > 0}>
                    {auditando.size > 0 ? `Inspecionando… (${auditando.size})` : `Inspecionar sites (${results.filter((l) => l.siteStatus === "tem_site" && !l.auditoria).length})`}
                  </button>
                )}
                <button onClick={salvarTodos}>Salvar todos ({filtered.length})</button>
              </div>

              <table>
                <thead>
                  <tr><th>Score</th><th>Negócio</th><th>Google</th><th>Telefone</th><th>Site</th><th></th></tr>
                </thead>
                <tbody>
                  {filtered.map((l) => (
                    <tr key={l.id}>
                      <td>{scoreBadge(l.score)}</td>
                      <td>
                        <div className="name">{l.nome}</div>
                        <div className="muted">{l.endereco}</div>
                      </td>
                      <td>{l.nota != null ? <>⭐ {l.nota.toFixed(1)} <span className="muted">({l.avaliacoes})</span></> : <span className="muted">—</span>}</td>
                      <td>
                        {l.telefone || <span className="muted">—</span>}
                        {l.telefone && !l.celular && <div className="muted small">fixo</div>}
                      </td>
                      <td>{siteCell(l)}</td>
                      <td><div className="actions">
                        <button className="wa" disabled={!l.whatsapp} onClick={() => abrirMensagem(l)}>WhatsApp</button>
                        <button disabled={savedIds.has(l.id)} onClick={() => salvar(l)}>{savedIds.has(l.id) ? "Salvo ✓" : "Salvar"}</button>
                        {l.mapsUrl && <a className="btn" href={l.mapsUrl} target="_blank" rel="noreferrer">Maps</a>}
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}

          {!results.length && !loading && (
            <div className="empty">
              <h2>Ache negócios sem site na sua região</h2>
              <p>Busque por segmento e cidade. Quem <b>não tem site</b> (ou só tem Instagram) recebe proposta de site ou agenda online. Quem <b>já tem site</b> passa por uma inspeção automática, e as falhas encontradas viram a mensagem de abordagem. Cada lead ganha uma nota de 0 a 100 de chance de fechar.</p>
            </div>
          )}
        </section>
      )}

      {tab === "leads" && (
        <section>
          <div className="stats">
            <div><b>{stats.total}</b><span>leads salvos</span></div>
            <div><b>{stats.contatados}</b><span>contatados</span></div>
            <div><b>{stats.taxa}%</b><span>taxa de resposta</span></div>
            <div><b>{stats.fechados}</b><span>fechados</span></div>
            <div className={stats.followHoje ? "alert" : ""}><b>{stats.followHoje}</b><span>follow-ups hoje</span></div>
          </div>
          <div className="toolbar">
            <div className="seg">
              {(["Todos", "Follow-up hoje", ...STATUSES] as const).map((s) => (
                <button key={s} className={filtroStatus === s ? "on" : ""} onClick={() => setFiltroStatus(s)}>{s}</button>
              ))}
            </div>
            <button onClick={exportCSV} disabled={!saved.length}>Exportar CSV</button>
          </div>
          {!leadsView.length ? (
            <div className="empty"><p>Nenhum lead aqui ainda.</p></div>
          ) : (
            <table>
              <thead><tr><th>Score</th><th>Negócio</th><th>Status</th><th>Follow-up</th><th>Notas</th><th></th></tr></thead>
              <tbody>
                {leadsView.map((l) => {
                  const atrasado = l.followUpEm && l.followUpEm <= today() && l.status === "Contatado";
                  return (
                    <tr key={l.id}>
                      <td>{scoreBadge(l.score)}</td>
                      <td>
                        <div className="name">{l.nome}</div>
                        <div className="muted">{l.segmento} · {l.cidade} · {l.telefone}</div>
                        <div>{siteCell(l)} {l.mensagensEnviadas > 0 && <span className="muted small">{l.mensagensEnviadas} msg</span>}</div>
                      </td>
                      <td>
                        <select value={l.status} onChange={(e) => updateLead(l.id, { status: e.target.value as Status, followUpEm: ["Contatado"].includes(e.target.value) ? l.followUpEm : null })}>
                          {STATUSES.map((s) => <option key={s}>{s}</option>)}
                        </select>
                      </td>
                      <td><input type="date" className={atrasado ? "late" : ""} value={l.followUpEm ?? ""} onChange={(e) => updateLead(l.id, { followUpEm: e.target.value || null })} /></td>
                      <td><textarea rows={2} value={l.notas} onChange={(e) => updateLead(l.id, { notas: e.target.value })} placeholder="ex: falar com a dona depois das 14h" /></td>
                      <td><div className="actions">
                        <button className="wa" disabled={!l.whatsapp} onClick={() => abrirMensagem(l, l.mensagensEnviadas === 0 ? undefined : l.mensagensEnviadas === 1 ? "fu-1" : "fu-2")}>
                          {l.mensagensEnviadas === 0 ? "WhatsApp" : "Follow-up"}
                        </button>
                        <button className="ghost" onClick={() => removeLead(l.id)} title="Remover">✕</button>
                      </div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
      )}

      {tab === "mensagens" && (
        <section>
          <div className="notice">
            Variáveis: <code>{"{saudacao}"}</code> <code>{"{nome}"}</code> <code>{"{cidade}"}</code> <code>{"{segmento}"}</code> <code>{"{nota}"}</code> <code>{"{avaliacoes}"}</code> <code>{"{elogio}"}</code> <code>{"{falhas}"}</code> <code>{"{falha_principal}"}</code> <code>{"{meu_nome}"}</code>.
            {" "}Assinando como: <input value={meuNome} onChange={(e) => setMeuNome(e.target.value)} placeholder="Seu nome" />
          </div>
          {Object.entries(grupos).map(([oferta, ts]) => (
            <div key={oferta} className="tplgroup">
              <h3>{oferta}</h3>
              {ts.map((t) => (
                <div key={t.id} className="tpl">
                  <div className="tplhead"><b>{t.titulo}</b><span className="muted">{t.quando}</span></div>
                  <textarea rows={6} value={t.texto} onChange={(e) => setTemplates((all) => all.map((x) => (x.id === t.id ? { ...x, texto: e.target.value } : x)))} />
                </div>
              ))}
            </div>
          ))}
          <button className="ghost" onClick={() => { if (confirm("Voltar todas as mensagens para o texto original?")) setTemplates(DEFAULT_TEMPLATES); }}>Restaurar mensagens originais</button>
        </section>
      )}

      {msgLead && (
        <div className="modal" onClick={() => setMsgLead(null)}>
          <div className="box" onClick={(e) => e.stopPropagation()}>
            <h3>Mensagem para {msgLead.nome}</h3>
            <select value={tplId} onChange={(e) => trocarTemplate(e.target.value)}>
              {Object.entries(grupos).map(([oferta, ts]) => (
                <optgroup key={oferta} label={oferta}>
                  {ts.map((t) => <option key={t.id} value={t.id}>{t.titulo}{t.id === suggestTemplate(msgLead) ? " ★ sugerida" : ""}</option>)}
                </optgroup>
              ))}
            </select>
            <p className="muted small">{templates.find((t) => t.id === tplId)?.quando}</p>
            <textarea rows={10} value={texto} onChange={(e) => setTexto(e.target.value)} />
            {!msgLead.celular && <p className="warn small">Este número parece fixo — pode não ter WhatsApp.</p>}
            <div className="row">
              <button className="ghost" onClick={() => setMsgLead(null)}>Cancelar</button>
              <button onClick={copiar}>Copiar</button>
              <button className="wa primary" onClick={enviarWhats}>Abrir no WhatsApp</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
