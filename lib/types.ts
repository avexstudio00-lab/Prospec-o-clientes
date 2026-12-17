export type SiteStatus = "sem_site" | "so_rede_social" | "tem_site";

export type Lead = {
  id: string;
  nome: string;
  segmento: string;
  cidade: string;
  endereco: string;
  telefone: string; // formato nacional, ex: (11) 98765-4321
  whatsapp: string | null; // só dígitos com 55, ex: 5511987654321 (null se não der pra montar)
  celular: boolean; // true = provavelmente tem WhatsApp
  site: string | null;
  siteStatus: SiteStatus;
  nota: number | null;
  avaliacoes: number;
  mapsUrl: string | null;
  categoria: string;
  score: number;
  auditoria?: Auditoria | null;
  redireciona?: string; // destino final quando o "site" redireciona para rede social
};

export type Problema = {
  id: string;
  gravidade: "critico" | "medio" | "baixo";
  titulo: string; // para você (técnico)
  msg: string; // para o cliente (linguagem simples); vazio = não entra na mensagem
};

export type Auditoria = {
  url: string;
  nota: number; // 0–100 (100 = site sem falhas)
  pagespeed: number | null;
  tempoMs: number;
  problemas: Problema[];
  verificadoEm: string;
};

export const STATUSES = [
  "Novo",
  "Contatado",
  "Respondeu",
  "Reunião",
  "Fechado",
  "Perdido",
] as const;
export type Status = (typeof STATUSES)[number];

export type SavedLead = Lead & {
  status: Status;
  notas: string;
  salvoEm: string; // ISO
  contatadoEm: string | null;
  respondeuEm?: string | null;
  followUpEm: string | null; // data YYYY-MM-DD
  mensagensEnviadas: number;
};

export type Template = {
  id: string;
  oferta: string; // agrupador: Site, Agendamento, Google, Follow-up
  titulo: string;
  quando: string; // dica de quando usar
  texto: string;
};
