# ServiFlow — Gestão inteligente de serviços

Aplicativo mobile (React Native + Expo) para prestadores de serviço autônomos — eletricistas, técnicos de informática,
mecânicos, instaladores, limpeza e manutenção — que hoje controlam tudo pelo WhatsApp, caderno e planilhas.

## O problema
Clientes, agenda, orçamentos, fotos e pagamentos ficam espalhados. O profissional perde horários, esquece cobranças,
confunde o que faturou com o que realmente recebeu e gasta tempo montando orçamento e escrevendo mensagem.

## A solução
Um app que centraliza a operação e conecta as etapas:
**Cliente → Orçamento → Aprovação → Agenda → Serviço → Fotos → Pagamento → Histórico → Financeiro.**

| Funcionalidade | Onde fica |
| --- | --- |
| Painel do dia: próximo atendimento, atrasos, cobranças, orçamentos aguardando, faturado × recebido | aba **Início** |
| Clientes com WhatsApp próprio, busca, filtros (com pendência, com agendamento, sem visita há 90 dias), histórico de serviços/orçamentos/pagamentos | aba **Clientes** |
| Agenda dia / semana / mês / por status, atrasados, reagendamento e aviso de conflito de horário | aba **Agenda** |
| Orçamentos com itens, catálogo, desconto, validade, condições de pagamento, expirado, duplicar, compartilhar e transformar em serviço | aba **Orçamentos** |
| Serviço: agendado → a caminho → em andamento → aguardando material → concluído, materiais e próximos passos | detalhe do serviço |
| Fotos **antes e depois** (câmera ou galeria), guardadas de forma permanente | detalhe do serviço |
| Pagamentos como lançamentos (total ou parcial, Pix/dinheiro/cartão/transferência, data), com estorno | serviço, **Financeiro** e painel |
| Financeiro: faturado, recebido, despesas, lucro estimado, 6 meses, inadimplentes | aba **Financeiro** |
| Mensagens com modelos personalizáveis (9 tipos) e envio pelo WhatsApp | serviço, cliente, **Ajustes → Modelos** |
| Notificações locais: lembrete, atraso, resumo do dia, pagamento pendente, orçamento vencendo | automático + **Ajustes** |
| Backup (exportar/importar) | **Ajustes → Dados e backup** |

### Inteligência artificial — transparente
Cada resultado mostra de onde veio: **“Gerado pelo Claude”**, **“Regras locais (offline)”**, **“Modelo padrão”** ou **“Seu modelo”**.

- **Orçamento por voz** — “instalar três tomadas, trocar o disjuntor do chuveiro e passar 12 metros de fio para a Mariana”
  vira itens com quantidades, preços do **seu catálogo** e a cliente identificada. Cada preço indica a origem
  (catálogo, histórico) e o que não tem referência fica marcado **“Informe o valor”** — a IA nunca inventa preço.
- **Assistente** — “Quem está me devendo?”, “Quanto faturei este mês?”, “Quanto cobrei da Mariana na última instalação?”,
  “Crie um orçamento para…”. Essas perguntas são respondidas por consultas diretas aos seus dados (exatas e offline);
  perguntas abertas vão para o Claude, se conectado.
- **Resumo do atendimento** salvo no histórico do cliente (sem chave: montado só com os fatos registrados).
- **Sugestão de valor** com base no catálogo, serviços parecidos e tempo estimado — sempre apresentada como sugestão.

Modos:
- **Offline (padrão, sem custo)** — regras locais sobre o catálogo e o histórico do profissional.
- **Claude (online)** — em *Ajustes → Inteligência artificial*, cole uma chave da API da Anthropic e escolha o modelo
  (Claude Opus 5.5, padrão, ou Claude Haiku 5.5, mais econômico). A chave fica no cofre seguro do aparelho
  (expo-secure-store) e não entra em backups. Pedidos recusados no Opus usam o recuo automático do servidor.

## Como rodar
Requisitos: Node.js **22.13+** e o app **Expo Go** no celular.

```bash
npm install
npx expo start          # escaneie o QR code com o Expo Go
npx expo start --web    # navegador
```

> Voz: no navegador (Chrome/Edge) o microfone usa o reconhecimento de fala do próprio navegador.
> No celular, toque no microfone e use o 🎤 do teclado (ditado nativo).
> Notificações agendadas funcionam no app no celular; no navegador não há agendamento local.

Na primeira abertura o app pergunta se você quer **começar do zero** ou **explorar com dados de demonstração**.
Os dados de demonstração podem ser apagados a qualquer momento em *Ajustes* (perfil e catálogo são mantidos).

## Qualidade
```bash
npm test            # 43 testes: regras financeiras, agenda, migração, IA local, assistente, notificações e fluxos do app
npm run typecheck
npm run lint
```
Os testes de fluxo renderizam o app real e percorrem orçamento por voz → aprovação → agendamento → execução →
pagamento parcial → financeiro.

## Roteiro sugerido para o vídeo (~30 s)
1. **Início (0–5 s)** — painel: próximo atendimento, “Precisa da sua atenção”, faturado × recebido.
2. **Orçamento por voz (5–12 s)** — Orçamentos → “Criar orçamento por voz” → falar → *Gerar* (preços com origem) → salvar.
3. **Aprovar e agendar (12–16 s)** — *Aprovado* → *Agendar agora* (dados já preenchidos, aviso de conflito).
4. **Serviço (16–23 s)** — *Iniciar* → foto antes/depois → *Concluir* → próximos passos → *Gerar resumo*.
5. **Pagamento e financeiro (23–30 s)** — *Registrar pagamento* (metade, Pix) → Financeiro com gráfico e devedores;
   fechar perguntando ao **Assistente** “Quem está me devendo?”.

## Estrutura
```
src/
  app/                 rotas (Expo Router): abas, serviço, cliente, orçamento, pagamento, despesa, mensagem,
                       assistente, ajustes, modelos
  components/          UI reutilizável (ui, Toast, JobCard, Pickers, PhotoSection, VoiceInput, Welcome)
  lib/
    domain/            regras de negócio puras (finanças, agenda, orçamentos, clientes)
    storage/           persistência versionada (AsyncStorage por coleção), migrações, segredos
    ai/                Claude (SDK oficial), motor local, modelos de mensagem, assistente
    store.tsx          estado global (toda escrita passa por um único ponto)
    notificationPlan.ts / notifications.ts   plano de lembretes (puro) + agendamento no aparelho
    photos.ts          fotos persistentes (documentos do app / data URI no web)
  theme.ts, types.ts
  __tests__/           testes (jest-expo)
n8n/                   automação opcional: lembrete ao cliente no dia anterior
```

Dados: schema v2, uma chave do AsyncStorage por coleção, com migração automática da v1 (o valor pago de cada serviço
vira um lançamento de pagamento; a chave antiga é mantida como cópia). Para milhares de registros por ano, o próximo
passo natural é expo-sqlite — a camada de domínio já é independente do armazenamento.
