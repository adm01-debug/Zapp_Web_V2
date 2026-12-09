# C100-11 — Desligar Sicoob Bridge (D2)

- **Estado**: BLOQUEADO
- **Prioridade**: P2
- **Anexo**: 04 · **Seção**: 3.1 Plano Contatos 100 etapas (29/09)

## Descrição e origem

Desligar Sicoob Bridge (D2).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.1 Plano Contatos 100 etapas (29/09)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): BLOQUEADO.
- **Planejado**: D2 = desligar; trigger dropado e edges removidas
- **Existe hoje** (evidência da auditoria): Trigger dropado (20260929380000); fontes só arquivados em docs/edge-functions-recovered/sicoob-bridge; edges seguem publicadas e toleradas em supabase/deployment-manifest.json:15 (orphan_allowlist)
- **Falta**: Apagar sicoob-bridge e sicoob-bridge-reply do projeto remoto e tirar da allowlist
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Duas funções esquecidas no ar (a -reply faz chamada externa à Sicoob) — superfície de ataque sem uso

## Dependências

Admin do Supabase (Joaquim)

## Critério de aceite

- D2 = desligar; trigger dropado e edges removidas
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Nota (C12, 09/12/2026): a tabela `sicoob_contact_mapping` fica de propósito

A tabela `public.sicoob_contact_mapping` (0 linhas, RLS admin/supervisor) é mantida **sem drop e sem tela**: ela
pertence à integração desligada pela D2 e criar UI reabriria o tipo de contato `sicoob_gifts`, que a Fase 2 de
contatos fechou. Está registrada como inativa em `docs/DB-INVENTORY.md` e comentada em
`supabase/migrations/20261209032220_comment_sicoob_contact_mapping.sql`. A pendência real continua sendo apagar as
edges `sicoob-bridge` e `sicoob-bridge-reply` do remoto e tirá-las da `orphan_allowlist` (passo de admin do
Supabase, fora do C12). Religar a integração exige decisão do dono, edge nova e tipo de contato definido antes.
