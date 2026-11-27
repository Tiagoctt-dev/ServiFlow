# Automações n8n do ServiFlow

## Lembrete do dia anterior — `lembrete-dia-anterior.json`

Todo dia às 18h (horário de Brasília) o n8n manda no WhatsApp de cada cliente com serviço marcado para o dia seguinte:

> Olá, Mariana! 👋
> Aqui é o Tiago, da TS Elétrica & Manutenção.
>
> Passando para lembrar do nosso serviço *amanhã, quinta-feira, 19/11 às 14:00*:
> 🔧 Troca de 3 tomadas
>
> Se precisar remarcar, é só responder esta mensagem. Até amanhã!

### Como funciona

```
App ServiFlow ──POST──▶ [Receber do ServiFlow] ─▶ [Guardar serviço]          (a cada mudança)

[Todo dia às 18h] ─▶ [Serviços de amanhã] ─▶ [Enviar WhatsApp]               (uma vez por dia)
```

1. Sempre que um serviço é **criado, alterado ou excluído**, o app envia uma cópia (JSON) para o Webhook.
2. O nó **Guardar serviço** mantém essa lista na *static data* do workflow. Serviços concluídos, cancelados ou
   excluídos saem da lista. Se a data mudar, o lembrete é enviado de novo para a nova data.
3. Às 18h, **Serviços de amanhã** separa os que caem amanhã e ainda não foram lembrados, e monta a mensagem.
4. **Enviar WhatsApp** manda a mensagem pela Evolution API.

### Passo a passo

1. No n8n: **Workflows → Import from File** e escolha `lembrete-dia-anterior.json`.
2. Abra o nó **Enviar WhatsApp** e troque:
   - `SUA-EVOLUTION-API.com` e `SUA-INSTANCIA` pela URL e pelo nome da sua instância;
   - `SUA-CHAVE-DA-EVOLUTION` pela sua API key (o ideal é mover isso para uma credencial *Header Auth*).
3. **Ative** o workflow (chave *Active* no canto superior direito).
4. Abra o nó **Receber do ServiFlow** e copie a **Production URL** (termina em `/webhook/serviflow`).
5. No app: **Ajustes → Automação (n8n)**, cole a URL e toque em **Testar, salvar e sincronizar**.
   O app envia os serviços futuros que já existem; os próximos vão sozinhos.

### Cuidados

- **Use a Production URL e deixe o workflow ativo.** A *static data* só é salva em execuções de produção:
  com a Test URL ou com "Execute workflow" manual, os serviços não ficam guardados.
- **O celular precisa alcançar o n8n.** `localhost` não funciona no celular. Use o n8n Cloud, um servidor com
  domínio, ou exponha o seu n8n local com um túnel (ngrok, Cloudflare Tunnel).
- **Sem WhatsApp API ainda?** Troque o nó *Enviar WhatsApp* por um nó **Telegram** ou **Send Email** mandando
  para você mesmo. Assim dá para ver o fluxo funcionando antes de configurar a Evolution API ou a WhatsApp Cloud API.
- O lembrete é marcado como enviado **antes** do envio, para nunca chegar duplicado. Se o envio falhar, aquele
  cliente não recebe o lembrete do dia (veja a aba *Executions* do n8n).

### Formato que o app envia

```json
{
  "event": "servico.criado",
  "sentAt": "2026-11-18T13:00:00.000Z",
  "business": { "name": "TS Elétrica & Manutenção", "professional": "Tiago Santos", "phone": "(11) 98888-7777" },
  "job": { "id": "k3x9", "title": "Troca de 3 tomadas", "date": "2026-11-19T17:00:00.000Z",
           "durationMin": 60, "status": "agendado", "price": 180, "paidAmount": 0 },
  "client": { "id": "c1", "name": "Mariana Souza", "phone": "(11) 99999-0000", "whatsapp": "5511999990000" }
}
```

Eventos: `servico.criado`, `servico.atualizado`, `servico.excluido` e `teste` (enviado ao salvar a URL em Ajustes).
