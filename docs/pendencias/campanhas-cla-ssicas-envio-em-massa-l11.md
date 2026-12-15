# L-11 — Campanhas Clássicas (envio em massa)

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P1
- **Anexo**: 08 · **Seção**: 3.2 Automação, chatbot e atendimento automático

## Descrição e origem

Campanhas Clássicas (envio em massa).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.2 Automação, chatbot e atendimento automático).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`PARCIAL`) vinha da auditoria de
12/10/2026 e **não foi reverificado desde então**. A entrega foi feita depois, por outra
sessão, e o documento ficou para trás.

- **Lacuna que o documento declarava**: motor de envio ou remover a tela (já há Talk X)
- **Prova de hoje**: A alternativa aceita ("remover a tela") foi executada: src/components/campaigns/ não existe mais (git log --diff-filter=D mostra a remoção) e nenhum arquivo de src/ lê `campaigns`/`campaign_contacts` — a única referência é o tipo gerado em src/integrations/supabase/types.ts; não há rota nem entrada de menu de "Campanhas Clássicas" (grep 0 em src/pages e src/App.tsx). Banco oficial: public.campaigns com 0 linhas (0 em status='sending') e campaign_contacts com 0 linhas, logo não há campanha presa em "enviando"; os únicos crons de campanha são talkx-scheduler-1min e multiplix-send-trigger.

Conferido por reverificação com refutação adversarial: a afirmação "já está pronto" foi
submetida a duas lentes independentes (ligação ponta a ponta e cobertura do escopo) e
**nenhuma conseguiu derrubá-la**. Um item cujo componente existisse sem estar ligado, ou
cuja entrega cobrisse só parte do critério de aceite, teria voltado para "ainda falta".

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: FORGOTTEN #1, CSF 35; Talk X é outro subsistema
- **Existe hoje** (evidência da auditoria): "Iniciar" só muda campaigns.status para sending (src/components/campaigns/CampaignsView.tsx:175); campaign_contacts sem consumidor em 82 Edges; talkx-scheduler lê talkx_campaigns, não campaigns (supabase/functions/talkx-scheduler/index.ts:148,166)
- **Falta**: motor de envio ou remover a tela (já há Talk X)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions, UI, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Campanha aparece "enviando" para sempre e ninguém recebe

## Dependências

decisão de produto (manter só Talk X?)

## Critério de aceite

- FORGOTTEN #1, CSF 35; Talk X é outro subsistema
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- [r4062] decisão de produto (manter só Talk Xé)
