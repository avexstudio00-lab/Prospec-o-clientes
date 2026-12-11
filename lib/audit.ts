import type { Auditoria, Problema } from "./types";

const PESO = { critico: 25, medio: 12, baixo: 5 } as const;

const DOMINIO_GRATUITO = /wixsite\.com|webnode|negocio\.site|business\.site|blogspot\.|wordpress\.com|weebly\.com|site123|godaddysites\.com|squarespace\.com|vercel\.app|netlify\.app|github\.io|carrd\.co|lojaintegrada|ueniweb|jimdosite/i;

type FetchResult = { ok: boolean; status: number; finalUrl: string; html: string; ms: number; erro?: string };

async function fetchPage(url: string, timeoutMs = 12000): Promise<FetchResult> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  const t0 = Date.now();
  try {
    const r = await fetch(url, {
      redirect: "follow",
      signal: ctrl.signal,
      cache: "no-store",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
        "Accept-Language": "pt-BR,pt;q=0.9",
      },
    });
    const html = (await r.text()).slice(0, 2_000_000);
    return { ok: r.ok, status: r.status, finalUrl: r.url || url, html, ms: Date.now() - t0 };
  } catch (e) {
    const err = e as Error & { cause?: { code?: string } };
    return { ok: false, status: 0, finalUrl: url, html: "", ms: Date.now() - t0, erro: err.cause?.code || err.name || err.message };
  } finally {
    clearTimeout(t);
  }
}

async function pageSpeed(url: string, key?: string): Promise<number | null> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 45000);
    const api = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(url)}&strategy=mobile&category=performance${key ? `&key=${key}` : ""}`;
    const r = await fetch(api, { signal: ctrl.signal, cache: "no-store" });
    clearTimeout(t);
    if (!r.ok) return null;
    const d = await r.json();
    const s = d?.lighthouseResult?.categories?.performance?.score;
    return typeof s === "number" ? Math.round(s * 100) : null;
  } catch {
    return null;
  }
}

function add(list: Problema[], p: Problema) { list.push(p); }

export async function auditarSite(rawUrl: string, opts: { pagespeedKey?: string } = {}): Promise<Auditoria> {
  let url = rawUrl.trim();
  if (!/^https?:\/\//i.test(url)) url = "https://" + url;
  const problemas: Problema[] = [];

  const psPromise = pageSpeed(url, opts.pagespeedKey); // PageSpeed é grátis; a chave só aumenta o limite

  let res = await fetchPage(url);
  // HTTPS falhou mas HTTP abre → certificado com problema
  if (!res.ok && res.status === 0 && url.startsWith("https://")) {
    const http = await fetchPage(url.replace(/^https:/, "http:"));
    if (http.ok) {
      add(problemas, {
        id: "ssl", gravidade: "critico", titulo: "Certificado de segurança (SSL) com problema",
        msg: "o navegador mostra o aviso de \"Não seguro\" quando alguém abre o site",
      });
      res = http;
    }
  }

  if (!res.ok) {
    add(problemas, {
      id: "fora", gravidade: "critico",
      titulo: res.status ? `Site com erro (HTTP ${res.status})` :
        res.erro === "ENOTFOUND" ? "Domínio não existe / expirou" :
        res.erro === "AbortError" ? "Site não abre (demorou mais de 12s)" : "Site não abre (sem resposta)",
      msg: "o site não está abrindo — tentei acessar e deu erro",
    });
    return fechar(url, res, problemas, await psPromise);
  }

  const html = res.html;
  const lower = html.toLowerCase();
  const final = res.finalUrl;

  if (final.startsWith("http://") && !problemas.some((p) => p.id === "ssl"))
    add(problemas, { id: "https", gravidade: "critico", titulo: "Sem HTTPS", msg: "o navegador mostra o aviso de \"Não seguro\" no site" });

  if (!/<meta[^>]+name=["']?viewport/i.test(html))
    add(problemas, { id: "mobile", gravidade: "critico", titulo: "Não adaptado ao celular (sem viewport)", msg: "o site não se adapta ao celular, que é por onde a maioria dos clientes acessa" });

  if (res.ms > 4000)
    add(problemas, { id: "lento", gravidade: "medio", titulo: `Lento para responder (${(res.ms / 1000).toFixed(1)}s)`, msg: `o site demorou ${(res.ms / 1000).toFixed(0)} segundos pra abrir — muita gente desiste antes` });

  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? "";
  if (!title || title.length < 8 || /^(home|início|inicio|untitled|document|my site|meu site)$/i.test(title))
    add(problemas, { id: "title", gravidade: "medio", titulo: `Título ruim para o Google ("${title || "vazio"}")`, msg: "a página não tem um título bem configurado, o que atrapalha aparecer no Google" });

  if (!/<meta[^>]+name=["']?description["']?[^>]+content=["'][^"']{20,}/i.test(html) &&
      !/<meta[^>]+content=["'][^"']{20,}["'][^>]+name=["']?description/i.test(html))
    add(problemas, { id: "desc", gravidade: "medio", titulo: "Sem meta description", msg: "falta a descrição que aparece no Google, então a busca mostra um texto qualquer da página" });

  if (!/wa\.me|api\.whatsapp|whatsapp\.com\/send|web\.whatsapp/i.test(html))
    add(problemas, { id: "whats", gravidade: "medio", titulo: "Sem botão de WhatsApp", msg: "não tem um botão de WhatsApp pro cliente chamar direto do site" });

  const host = (() => { try { return new URL(final).hostname; } catch { return ""; } })();
  if (DOMINIO_GRATUITO.test(host))
    add(problemas, { id: "dominio", gravidade: "medio", titulo: `Domínio gratuito (${host})`, msg: `o site está num endereço gratuito (${host}), o que passa menos confiança` });

  const anos = [...html.matchAll(/(?:©|&copy;|copyright)\s*(?:\d{4}\s*[-–]\s*)?(\d{4})/gi)].map((m) => +m[1]);
  const anoAtual = new Date().getFullYear();
  if (anos.length && Math.max(...anos) <= anoAtual - 2)
    add(problemas, { id: "ano", gravidade: "baixo", titulo: `Rodapé desatualizado (© ${Math.max(...anos)})`, msg: `o rodapé ainda está com © ${Math.max(...anos)}, passando impressão de site abandonado` });

  if (!/property=["']?og:image/i.test(html))
    add(problemas, { id: "og", gravidade: "baixo", titulo: "Sem imagem de compartilhamento (og:image)", msg: "quando alguém manda o link no WhatsApp, não aparece imagem nem descrição" });

  if (!/gtag\(|googletagmanager|google-analytics|fbq\(|clarity\.ms/i.test(lower))
    add(problemas, { id: "analytics", gravidade: "baixo", titulo: "Sem medição de visitas (Analytics/Pixel)", msg: "não tem medição de visitas, então vocês não sabem quantos clientes chegam pelo site" });

  if (!/rel=["']?(?:shortcut )?icon/i.test(html))
    add(problemas, { id: "favicon", gravidade: "baixo", titulo: "Sem favicon", msg: "" });

  return fechar(final, res, problemas, await psPromise);
}

function fechar(url: string, res: FetchResult, problemas: Problema[], ps: number | null): Auditoria {
  if (ps !== null && ps < 50)
    problemas.push({ id: "pagespeed", gravidade: ps < 30 ? "critico" : "medio", titulo: `PageSpeed celular: ${ps}/100`, msg: `no teste do próprio Google, o site tirou ${ps}/100 de velocidade no celular` });
  const ordem = { critico: 0, medio: 1, baixo: 2 };
  problemas.sort((a, b) => ordem[a.gravidade] - ordem[b.gravidade]);
  const nota = Math.max(0, 100 - problemas.reduce((s, p) => s + PESO[p.gravidade], 0));
  return { url, nota, pagespeed: ps, tempoMs: res.ms, problemas, verificadoEm: new Date().toISOString() };
}
