import type { Lead, Template } from "./types";

/**
 * Regras que seguimos em todas as mensagens (é o que faz ter resposta):
 * 1. Curta — cabe na tela do celular sem "ler mais".
 * 2. Personalizada — nome do negócio + um dado real (nota, avaliações, cidade).
 * 3. Sem link, sem preço e sem "pitch" na 1ª mensagem (link de desconhecido = spam).
 * 4. Termina com UMA pergunta fácil de responder com "sim"/"pode".
 * 5. Follow-up educado em 2 e 5 dias — metade das respostas vem do follow-up.
 *
 * Variáveis: {saudacao} {nome} {cidade} {segmento} {nota} {avaliacoes} {elogio} {falhas} {meu_nome}
 */
export const DEFAULT_TEMPLATES: Template[] = [
  {
    id: "site-elogio",
    oferta: "Site",
    titulo: "Elogio + pergunta (padrão)",
    quando: "Negócio sem site e com boas avaliações. Melhor equilíbrio entre taxa de resposta e qualificação.",
    texto:
      "{saudacao}! Tudo bem? Vi a {nome} no Google{elogio} 👏\n\nReparei que vocês ainda não têm site, então quem pesquisa \"{segmento} em {cidade}\" acaba caindo no concorrente.\n\nSou o {meu_nome}, da Avex Studio. Posso te mandar um exemplo de como ficaria o site de vocês?",
  },
  {
    id: "site-previa",
    oferta: "Site",
    titulo: "Prévia pronta (maior resposta)",
    quando: "Use nos leads com score alto. Exige montar a prévia antes (deploy no Vercel da Avex). É a que mais converte.",
    texto:
      "{saudacao}! Aqui é o {meu_nome}, da Avex Studio 🙂\n\nMontei uma prévia de site pra {nome}, usando as fotos e avaliações que vocês já têm no Google. Ficou bem bonita!\n\nSem compromisso nenhum — posso te mandar o link pra você ver?",
  },
  {
    id: "site-pergunta",
    oferta: "Site",
    titulo: "Pergunta curiosa (puxa conversa)",
    quando: "Quando você quer só abrir conversa, sem vender nada ainda. Ótima pra donos desconfiados.",
    texto:
      "{saudacao}! É da {nome}? 😊\n\nPergunta rápida: hoje a maioria dos clientes de vocês chega por indicação, Instagram ou pelo Google?",
  },
  {
    id: "site-instagram",
    oferta: "Site",
    titulo: "Só tem Instagram",
    quando: "O link do Google aponta pra Instagram/Linktree/WhatsApp.",
    texto:
      "{saudacao}! Tudo bem? Vi que o link da {nome} no Google leva pro Instagram{elogio}.\n\nFunciona, mas quem pesquisa no Google normalmente quer ver preço, endereço e horário rapidinho — e acaba indo pra quem tem site.\n\nSou o {meu_nome}, da Avex Studio. Quer que eu te mostre um exemplo de site simples que resolveria isso?",
  },
  {
    id: "site-falhas",
    oferta: "Site com falhas",
    titulo: "Diagnóstico do site (padrão)",
    quando: "Negócio que já tem site e a inspeção achou falhas. {falhas} vira a lista das 3 mais graves, em linguagem simples.",
    texto:
      "{saudacao}! Tudo bem? Dei uma olhada no site da {nome} e encontrei alguns pontos que podem estar fazendo vocês perderem clientes:\n\n{falhas}\n\nSou o {meu_nome}, da Avex Studio. São ajustes rápidos — posso te mandar o diagnóstico completo, sem custo?",
  },
  {
    id: "site-falhas-curta",
    oferta: "Site com falhas",
    titulo: "Uma falha só (mais curta)",
    quando: "Quando a falha principal é bem visível (site fora do ar, 'Não seguro', não abre no celular).",
    texto:
      "{saudacao}! É da {nome}? Fui acessar o site de vocês e vi que {falha_principal}.\n\nAchei que valia avisar 🙂 Sou o {meu_nome}, da Avex Studio — quer que eu te explique como resolver?",
  },
  {
    id: "agenda",
    oferta: "Agendamento",
    titulo: "Agenda online",
    quando: "Salões, barbearias, estúdios, clínicas, podologia, estética — quem vive de horário marcado.",
    texto:
      "{saudacao}! Tudo bem? Vi a {nome} no Google{elogio} 👏\n\nVocês ainda marcam os horários pelo WhatsApp, na mão?\n\nPergunto porque fiz um sistema em que o cliente agenda sozinho pelo link, recebe lembrete e vocês param de perder horário. Sou o {meu_nome}, da Avex Studio — posso te mostrar como funciona?",
  },
  {
    id: "google-relatorio",
    oferta: "Google",
    titulo: "Avaliações e Google",
    quando: "Negócios com muitas avaliações (mesmo os que têm site). Oferta do relatório mensal.",
    texto:
      "{saudacao}! Vi que a {nome} já tem {avaliacoes} avaliações no Google, nota {nota} — muito bom!\n\nVocês acompanham quando entra uma avaliação negativa? Uma só sem resposta derruba bastante a confiança de quem está pesquisando.\n\nSou o {meu_nome}, da Avex Studio. Posso te mandar um diagnóstico gratuito do perfil de vocês?",
  },
  {
    id: "fu-1",
    oferta: "Follow-up",
    titulo: "Follow-up 1 (2 dias depois)",
    quando: "Sem resposta após 2 dias.",
    texto:
      "Oi! Só passando pra sua mensagem não se perder no meio das outras 🙂\n\nPosso te mandar o exemplo pra {nome}? Leva 1 minutinho pra ver.",
  },
  {
    id: "fu-2",
    oferta: "Follow-up",
    titulo: "Follow-up 2 (5 dias depois, último)",
    quando: "Último contato. Depois disso, marque como Perdido e siga.",
    texto:
      "Última mensagem por aqui, prometo! 😄\n\nSe não for o momento, tudo bem. Se um dia quiser ver como ficaria o site da {nome}, é só responder \"quero\" que eu te mando.",
  },
];

function saudacao(d = new Date()) {
  const h = d.getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

function fmtNota(n: number | null) {
  return n === null ? "" : n.toFixed(1).replace(".", ",");
}

export function fillTemplate(texto: string, lead: Lead, meuNome: string) {
  const temElogio = lead.nota !== null && lead.nota >= 4 && lead.avaliacoes >= 5;
  const vars: Record<string, string> = {
    saudacao: saudacao(),
    nome: lead.nome,
    cidade: lead.cidade,
    segmento: lead.segmento.toLowerCase(),
    nota: fmtNota(lead.nota),
    avaliacoes: String(lead.avaliacoes),
    elogio: temElogio ? ` — ${fmtNota(lead.nota)} estrelas com ${lead.avaliacoes} avaliações` : "",
    meu_nome: meuNome || "Matheus",
    falhas: (lead.auditoria?.problemas ?? []).filter((p) => p.msg).slice(0, 3).map((p) => "• " + p.msg.charAt(0).toUpperCase() + p.msg.slice(1)).join("\n"),
    falha_principal: lead.auditoria?.problemas.find((p) => p.msg)?.msg ?? "dá pra melhorar alguns pontos",
  };
  return texto.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
}

/** Sugere o melhor template para o lead. */
export function suggestTemplate(lead: Lead): string {
  const agenda = /sal[aã]o|barbear|est[eé]tica|manicure|unha|podolog|cl[ií]nica|est[uú]dio|massag|sobrancelha|cabeleire|pilates|personal|fisioter|dentist|odonto|psic|nutri/i;
  if (lead.siteStatus === "so_rede_social") return "site-instagram";
  if (lead.siteStatus === "tem_site") {
    const graves = lead.auditoria?.problemas.filter((p) => p.msg && p.gravidade !== "baixo") ?? [];
    if (graves.length >= 2) return "site-falhas";
    if (graves.length === 1) return "site-falhas-curta";
    return "google-relatorio";
  }
  if (agenda.test(lead.segmento + " " + lead.categoria)) return "agenda";
  return "site-elogio";
}
