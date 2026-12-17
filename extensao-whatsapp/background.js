// Fala com o Avex Leads (o content script do WhatsApp não pode, por causa do CORS).
async function config() {
  const { appUrl = "", token = "" } = await chrome.storage.local.get(["appUrl", "token"]);
  return { appUrl: appUrl.replace(/\/$/, ""), token };
}

async function chamar(metodo, corpo) {
  const { appUrl, token } = await config();
  if (!appUrl || !token) throw new Error("Configure o endereço do app e o token no ícone da extensão.");
  const r = await fetch(`${appUrl}/api/whatsapp`, {
    method: metodo,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(dados.error || `Erro ${r.status}`);
  return dados;
}

async function registrar(patch) {
  const { estado = {} } = await chrome.storage.local.get("estado");
  await chrome.storage.local.set({ estado: { ...estado, ...patch, em: new Date().toISOString() } });
}

chrome.runtime.onMessage.addListener((msg, _sender, responder) => {
  (async () => {
    try {
      if (msg.tipo === "aguardando") {
        const { aguardando } = await chamar("GET");
        await registrar({ aguardando: aguardando.length, erro: null });
        responder({ ok: true, aguardando });
      } else if (msg.tipo === "respostas") {
        const { marcados } = await chamar("POST", { respostas: msg.chaves });
        const { historico = [] } = await chrome.storage.local.get("historico");
        const novos = marcados.map((nome) => ({ nome, em: new Date().toISOString() }));
        await chrome.storage.local.set({ historico: [...novos, ...historico].slice(0, 30) });
        await registrar({ erro: null });
        responder({ ok: true, marcados });
      } else if (msg.tipo === "visto") {
        await registrar({ conversasLidas: msg.conversas, casados: msg.casados, erro: null });
        responder({ ok: true });
      }
    } catch (e) {
      await registrar({ erro: e.message });
      responder({ ok: false, erro: e.message });
    }
  })();
  return true; // resposta assíncrona
});
