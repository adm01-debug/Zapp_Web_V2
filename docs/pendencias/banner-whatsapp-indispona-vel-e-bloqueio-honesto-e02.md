# E02 — Banner "WhatsApp indisponível" e bloqueio honesto no compositor

- **Estado**: ENTREGUE — ✅ IMPLEMENTADO
- **Prioridade**: P1
- **Anexo**: 05 · **Seção**: 3.7 Multi-conexão Evolution GO (50)

## Descrição e origem

Banner "WhatsApp indisponível" e bloqueio honesto no compositor.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.7 Multi-conexão Evolution GO (50)).

## O que faltava

O aviso da janela de manutenção (`global_settings.whatsapp_maintenance_until`, proteção
contra bloqueio da Meta) existia só em dois lugares: a edge `evolution-api` recusava o
connect e o `EvolutionDisconnectBanner` avisava antes do clique de reconexão. **O
compositor não sabia de nada**: o agente digitava, apertava Enter e a mensagem não saía —
sem motivo visível.

## O que foi feito

| Camada | Arquivo | Mudança |
| --- | --- | --- |
| Hook | `src/hooks/inbox/useMensagemBloqueadaPorManutencao.ts` (novo) | Consulta `evolution-api/maintenance-status` (mesma fonte do banner de reconexão; o front não lê `global_settings` por causa da RLS admin/supervisor), revalida no relógio do navegador e expõe `{ bloqueada, until, motivo }`. Poll de 60 s. Falha de transporte/erro = liberado (o bloqueio real continua na edge; rede instável não pode calar o atendente). |
| Aviso | `ChatInputArea.tsx` | Faixa amarela acima da caixa de mensagem com o motivo e o fim no fuso do app (`America/Sao_Paulo`), `role="status"` + `aria-live`. |
| Botão | `ChatInputArea.tsx` | "Enviar" desabilitado com tooltip "Envio travado: WhatsApp em manutenção". |
| Atalho | `ChatInputArea.tsx` | Enter sem Shift não dispara o envio (fecha o caminho que o botão sozinho não fechava). |
| Rascunho | — | Nada muda: `inboxDraftSession` continua gravando o texto; ao fim da janela o refetch libera o botão sem recarregar a página. |
| Edição | `ChatInputArea.tsx` | "Confirmar edição" continua liberado — editar mensagem já enviada não abre conexão nova. |

## Evidência (local, 05/12/2026)

- `ChatInputArea.trava-manutencao-e02.test.tsx` — 4/4: aviso com data no fuso de
  Brasília, botão desabilitado, Enter não envia e o texto permanece no editor, janela
  vencida no relógio local não trava, erro da sonda não trava.
- `useMensagemBloqueadaPorManutencao.test.ts` — 4/4: janela futura trava, vencida não,
  `active=false`/data inválida não, motivo convertido para BRT (15:00Z → 12:00).
- Suíte `src/components/inbox/chat` + `src/hooks/inbox`: **698 passed** (1 expected fail).

## Critério de aceite

- [x] Banner + trava de envio com motivo
- [x] Integração de ponta a ponta (banco → edge → UI), sem regressão

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO
