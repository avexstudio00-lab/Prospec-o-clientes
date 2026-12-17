const $ = (id) => document.getElementById(id);

async function carregar() {
  const { appUrl = "", token = "", estado = {}, historico = [] } = await chrome.storage.local.get(["appUrl", "token", "estado", "historico"]);
  $("appUrl").value = appUrl;
  $("token").value = token;
  mostrarEstado(estado);
  $("historico").innerHTML = historico.length
    ? historico.map((h) => `<li>${escapar(h.nome)} <span class="muted">${new Date(h.em).toLocaleString("pt-BR")}</span></li>`).join("")
    : '<li class="muted">nenhum ainda</li>';
}

function escapar(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}

function mostrarEstado(e) {
  if (!e || !e.em) return;
  const quando = new Date(e.em).toLocaleTimeString("pt-BR");
  $("status").innerHTML = e.erro
    ? `<span class="erro">Erro: ${escapar(e.erro)}</span><br><span class="muted">${quando}</span>`
    : `✅ Conectado. <b>${e.aguardando ?? "?"}</b> leads aguardando resposta.` +
      (e.conversasLidas != null ? `<br><span class="muted">Última conferência: ${e.conversasLidas} conversas lidas, ${e.casados} de leads · ${quando}</span>` : `<br><span class="muted">${quando}</span>`);
}

$("gerar").onclick = async () => {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const token = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  $("token").value = token;
  await navigator.clipboard.writeText(token).catch(() => {});
  $("status").innerHTML = 'Token novo gerado e copiado. Cole na Vercel como <b>WHATSAPP_EXT_TOKEN</b>, faça o Redeploy e depois clique em "Salvar e testar".';
};

$("salvar").onclick = async () => {
  let appUrl = $("appUrl").value.trim().replace(/\/$/, "");
  if (appUrl && !/^https?:\/\//.test(appUrl)) appUrl = "https://" + appUrl;
  const token = $("token").value.replace(/\s+/g, "");
  // domínio próprio (fora de vercel.app) precisa de permissão extra
  if (appUrl && !/\.vercel\.app$/.test(new URL(appUrl).hostname)) {
    const ok = await chrome.permissions.request({ origins: [new URL(appUrl).origin + "/*"] });
    if (!ok) { $("status").innerHTML = '<span class="erro">Sem permissão para acessar esse endereço.</span>'; return; }
  }
  await chrome.storage.local.set({ appUrl, token });
  $("status").textContent = "Testando…";
  const r = await chrome.runtime.sendMessage({ tipo: "aguardando" });
  const { estado = {} } = await chrome.storage.local.get("estado");
  if (!r.ok) estado.erro = r.erro;
  mostrarEstado(estado);
};

carregar();
