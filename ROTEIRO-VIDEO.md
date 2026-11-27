# ServiFlow — Roteiro do vídeo (~30 s) e da apresentação

## Antes de gravar (2 min)
1. No terminal da pasta do projeto: `npx expo start`
2. **Opção A — celular (recomendada, parece app de verdade):** abra o Expo Go, escaneie o QR code e grave com o
   gravador de tela do celular (Android: atalhos rápidos → "Gravar tela"; iPhone: Central de Controle → ⏺).
3. **Opção B — computador:** `npx expo start --web`, abra no Chrome, aperte `F12` → ícone de celular
   (Ctrl+Shift+M) → escolha "iPhone 14" e grave com `Win + Alt + R` (Xbox Game Bar).
4. Na tela inicial escolha **"Ver demonstração"** (dados de exemplo já prontos).
   Para regravar do zero: *Ajustes → apagar dados de demonstração* ou limpe os dados do site.
5. Ative o "Não perturbe" do celular e deixe a bateria/hora visíveis limpas.

> Dica: grave 2–3 tomadas de cada trecho e corte no CapCut/Clipchamp. É mais fácil do que acertar 30 s seguidos.
> Se o microfone não funcionar na hora, digite a frase no campo — o resultado é o mesmo.

## Roteiro (o que tocar × o que falar/legendar)

| Tempo | Na tela | Narração / legenda |
| --- | --- | --- |
| 0–5 s | **Início**: próximo atendimento, "Precisa da sua atenção", faturado × recebido | "O ServiFlow organiza o dia do prestador de serviço: clientes, agenda, orçamentos e pagamentos num lugar só." |
| 5–12 s | **Orçamentos → Criar orçamento por voz** → falar *"instalar três tomadas, trocar o disjuntor do chuveiro e passar 12 metros de fio para a Mariana"* → **Gerar orçamento** → rolar até os itens | "Eu falo o serviço e a IA monta o orçamento com os preços do meu catálogo — e nunca inventa preço." |
| 12–16 s | Salvar → **Aprovado** → **Agendar agora** | "Aprovou? Vira agendamento com um toque." |
| 16–23 s | No serviço: **Iniciar** → foto **antes/depois** → **Concluir** | "Durante o atendimento registro o status e as fotos de antes e depois." |
| 23–27 s | **Registrar pagamento** (metade, Pix) → aba **Financeiro** | "Controlo o que faturei e o que realmente recebi." |
| 27–30 s | Botão ✨ → **Assistente** → "Quem está me devendo?" | "E pergunto direto: quem está me devendo?" |

## Apresentação em sala (3–5 min)
1. **Problema (30 s)** — eletricistas, técnicos, mecânicos e diaristas controlam tudo no WhatsApp, caderno e
   planilha: perdem horários, esquecem cobranças, não sabem quanto realmente receberam.
2. **Para quem (15 s)** — prestador autônomo, sozinho, que atende de 3 a 10 clientes por dia.
3. **Demo ao vivo (2–3 min)** — siga o roteiro acima com calma. Mostre também:
   - **Clientes** → filtro "Com pendência" e o histórico de um cliente;
   - **Agenda** dia/semana/mês e o aviso de conflito de horário;
   - **Mensagem pelo WhatsApp** com modelo pronto ("Avisar cliente" no Início).
4. **Diferencial (30 s)** — IA transparente: cada resultado mostra a origem ("Regras locais (offline)",
   "Gerado pelo Claude", "Preço do catálogo"). Funciona **offline e sem custo**; com chave da Anthropic usa o Claude.
5. **Tecnologia (20 s)** — React Native + Expo SDK 58, Expo Router, armazenamento local com backup,
   notificações locais, 43 testes automatizados.
6. **Próximos passos (15 s)** — sincronização na nuvem, emissão de recibo/NF, cobrança por Pix com QR code,
   assinatura mensal como modelo de negócio.

### Plano B para a apresentação
- Tenha o **vídeo** aberto no notebook caso a internet/Wi-Fi da sala falhe.
- O app roda offline depois de carregado; no web, deixe a aba já aberta antes de começar.
