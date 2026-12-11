# Avex Leads

Ferramenta de prospecção da Avex Studio. Você busca por **segmento + cidade**, ela encontra no Google os negócios **sem site** (ou que só têm Instagram/Linktree), dá um **score de 0 a 100** de chance de fechar e abre o **WhatsApp com a mensagem já personalizada**.

## O que tem
- **Prospecção:** busca no Google Places (até 60 resultados por busca), ignora negócios fechados, filtra "sem site" / "só rede social" / "todos" e "só celular".
- **Inspeção de sites:** para quem já tem site, o botão "Inspecionar sites" verifica: site fora do ar / domínio expirado, certificado SSL, HTTPS, adaptação ao celular, velocidade, nota do PageSpeed (celular), título e descrição pro Google, botão de WhatsApp, domínio gratuito, rodapé desatualizado, imagem de compartilhamento e Analytics. Cada site ganha nota 0–100 e as falhas viram a mensagem de abordagem.
- **Score:** sem site (+45) ou só rede social (+38), movimento pelas avaliações (até +30), nota boa (até +10), celular/WhatsApp (+15).
- **Mensagens:** 8 modelos (Site, Agendamento, Google, Follow-up). O app sugere o melhor para cada lead e preenche nome, nota, avaliações, cidade, saudação e seu nome. Dá pra editar tudo na aba Mensagens.
- **Meus leads:** funil (Novo → Contatado → Respondeu → Reunião → Fechado/Perdido), follow-up agendado automático (2 dias, depois +3), notas, taxa de resposta e exportação CSV (abre direto no Excel).

> Os leads salvos ficam no navegador (localStorage). Próximo passo sugerido: mover para o Supabase para acessar do celular e do PC.

## Rodar
```bash
npm install
cp .env.example .env.local   # coloque a chave do Google
npm run dev                  # http://localhost:3000
```
Sem a chave, a busca mostra um aviso pedindo para configurar a `GOOGLE_PLACES_API_KEY` (o app só trabalha com dados reais do Google Maps).

## Chave de busca

### Opção 1 — SerpApi (recomendada: grátis, sem cartão)
1. Crie uma conta em serpapi.com (plano Free: 250 buscas por mês, sem cartão).
2. No painel, copie a **Private API Key**.
3. Na Vercel, crie a variável `SERPAPI_KEY` com essa chave.

Cada 20 resultados gastam 1 busca. Quando as 250 acabam, a SerpApi para de responder até o mês seguinte. Não existe cobrança automática.

### Opção 2 — Google Places API (New)
Exige faturamento ativo no Google Cloud (cartão aprovado ou pré-pagamento). Variável: `GOOGLE_PLACES_API_KEY`. Se as duas estiverem configuradas, o app usa a SerpApi.

### PageSpeed (opcional)
A inspeção de sites usa o PageSpeed do Google, que é gratuito e funciona até sem chave (com limite menor). Para mais folga, coloque uma chave do Google Cloud em `PAGESPEED_API_KEY`. O PageSpeed não precisa de faturamento.

## Deploy na Vercel
1. Suba esta pasta para um repo no GitHub da Avex.
2. Na Vercel: New Project → importe o repo.
3. Em Environment Variables: `SERPAPI_KEY` (ou `GOOGLE_PLACES_API_KEY`) e **`APP_PASSWORD`** (obrigatório na prática — sem senha, qualquer pessoa com o link gasta sua cota do Google).
4. Ao abrir, o navegador pede usuário/senha: usuário pode ser qualquer coisa, senha é a `APP_PASSWORD`.

## Boas práticas de abordagem (pra não ser bloqueado no WhatsApp)
- Envie manualmente, **20–40 mensagens por dia** no máximo, de preferência num número comercial (WhatsApp Business) já aquecido.
- Uma mensagem por vez, sem link na primeira. Se a pessoa pedir pra não mandar mais, marque **Perdido** e não insista.
- Horário bom: terça a quinta, 9h–11h e 14h–17h. Evite horário de pico do negócio (ex: barbearia no sábado).
- Use o modelo **"Prévia pronta"** nos leads com score 85+: montar a prévia antes (no Vercel da Avex) é o que mais gera resposta.
