-- Avex Leads — banco no Supabase (projeto "Prospectador")
-- Rode este arquivo inteiro no SQL Editor do Supabase.
-- O app acessa o banco só pelo servidor (chave service_role), então o RLS fica
-- ligado SEM políticas: ninguém consegue ler as tabelas direto do navegador.

create table if not exists public.leads (
  id                 text primary key,            -- id do lugar no Google Maps
  dados              jsonb not null,               -- lead completo (nome, telefone, site, inspeção…)
  status             text not null default 'Novo',
  notas              text not null default '',
  whatsapp           text,                         -- só dígitos, com 55
  wa_chave           text,                         -- DDD + 8 últimos dígitos (casa com o WhatsApp Web)
  salvo_em           timestamptz not null default now(),
  contatado_em       timestamptz,
  respondeu_em       timestamptz,
  follow_up_em       date,
  mensagens_enviadas int not null default 0,
  updated_at         timestamptz not null default now()
);
create index if not exists leads_wa_chave_idx on public.leads (wa_chave);
create index if not exists leads_status_idx on public.leads (status);

-- Memória das buscas: repetir a mesma busca não gasta cota.
create table if not exists public.buscas (
  chave      text primary key,                     -- segmento|cidade|paginas (minúsculas)
  segmento   text not null,
  cidade     text not null,
  paginas    int not null,
  provedor   text,
  leads      jsonb not null,
  criado_em  timestamptz not null default now()
);

-- Ajustes do app (modelos de mensagem, nome de quem assina…)
create table if not exists public.ajustes (
  chave      text primary key,
  valor      jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.leads   enable row level security;
alter table public.buscas  enable row level security;
alter table public.ajustes enable row level security;
