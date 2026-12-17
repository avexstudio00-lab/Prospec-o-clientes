// Roda dentro do WhatsApp Web. Só LÊ a lista de conversas da esquerda:
// para cada conversa cujo número é de um lead "Contatado", vê se a última
// mensagem veio do cliente (sem o ✓ de mensagem enviada) ou se há mensagem não lida.
// Nada do texto das conversas sai daqui: só a "chave" do número (DDD + 8 dígitos).

(() => {
  const INTERVALO_SCAN = 15000; // 15 s
  const INTERVALO_LISTA = 120000; // 2 min
  let aguardando = new Map(); // chave -> nome
  let ultimaLista = 0;
  const jaEnviados = new Set();

  function waChave(texto) {
    let d = (texto || "").replace(/\D/g, "");
    if (d.startsWith("55") && d.length >= 12) d = d.slice(2);
    if (d.length < 10 || d.length > 11) return null;
    return d.slice(0, 2) + d.slice(-8);
  }

  function pareceTelefone(texto) {
    return /^\+?[\d\s().-]{10,20}$/.test((texto || "").trim());
  }

  function enviar(msg) {
    return new Promise((ok) => {
      try { chrome.runtime.sendMessage(msg, (r) => ok(r || { ok: false })); } catch { ok({ ok: false }); }
    });
  }

  async function atualizarLista() {
    const r = await enviar({ tipo: "aguardando" });
    if (r.ok) {
      aguardando = new Map(r.aguardando.map((l) => [l.chave, l.nome]));
      ultimaLista = Date.now();
    }
  }

  const ICONES_ENVIADO = '[data-icon="status-check"],[data-icon="status-dblcheck"],[data-icon="msg-check"],[data-icon="msg-dblcheck"],[data-icon="status-time"],[data-icon="msg-time"],[data-icon*="dblcheck"],[data-icon$="-check"]';

  function linhasDeConversa() {
    const painel = document.querySelector("#pane-side");
    if (!painel) return [];
    const linhas = painel.querySelectorAll('[role="listitem"], [role="row"]');
    return [...linhas];
  }

  function lerLinha(linha) {
    const tituloEl = linha.querySelector("span[title]");
    const titulo = tituloEl?.getAttribute("title") || tituloEl?.textContent || "";
    if (!pareceTelefone(titulo)) return null; // contato salvo com nome: não dá para casar
    const chave = waChave(titulo);
    if (!chave) return null;
    const naoLida = [...linha.querySelectorAll("[aria-label]")].some((el) => /não lida|nao lida|unread/i.test(el.getAttribute("aria-label")));
    const ultimaFoiMinha = Boolean(linha.querySelector(ICONES_ENVIADO));
    return { chave, respondeu: naoLida || !ultimaFoiMinha };
  }

  function selo(texto) {
    let el = document.getElementById("avex-leads-selo");
    if (!el) {
      el = document.createElement("div");
      el.id = "avex-leads-selo";
      el.style.cssText = "position:fixed;bottom:12px;right:12px;z-index:9999;background:#7c5cff;color:#fff;font:12px system-ui;padding:6px 10px;border-radius:99px;box-shadow:0 2px 8px #0004;opacity:.9;pointer-events:none";
      document.body.appendChild(el);
    }
    el.textContent = texto;
  }

  async function varrer() {
    if (Date.now() - ultimaLista > INTERVALO_LISTA) await atualizarLista();
    const linhas = linhasDeConversa();
    if (!linhas.length) return;
    const respondidas = [];
    let casados = 0;
    for (const linha of linhas) {
      const info = lerLinha(linha);
      if (!info || !aguardando.has(info.chave)) continue;
      casados++;
      if (info.respondeu && !jaEnviados.has(info.chave)) respondidas.push(info.chave);
    }
    enviar({ tipo: "visto", conversas: linhas.length, casados });
    if (respondidas.length) {
      const r = await enviar({ tipo: "respostas", chaves: respondidas });
      if (r.ok) {
        respondidas.forEach((c) => { jaEnviados.add(c); aguardando.delete(c); });
        if (r.marcados?.length) selo(`Avex: ${r.marcados.length} respondeu → ${r.marcados.join(", ")}`);
      }
    } else {
      selo(`Avex Leads: ${aguardando.size} aguardando resposta`);
    }
  }

  setTimeout(varrer, 5000);
  setInterval(varrer, INTERVALO_SCAN);
})();
