# SB-93 — Impacto de ligar a flag

- **Estado**: PARCIAL (01/12/2026) — PR #3521
  - Mapa entregue em `docs/design/evidence/sidebar-3-secoes/flag-impacto.md`: gate, 12 hooks + o `health` do painel admin, 8 telas, o que escreve (`enqueueSync`, `linkEmailContactCompany`, `mutate`) e o estado com o CRM fora.
  - Achado: a flag já está `true` em produção desde 13/10/2026 (SELECT em `feature_flags`, 01/12/2026) e a edge só relê a flag nas ações de e-mail.
  - Falta o segundo critério ("nenhum erro conhecido aberto"): SB-91 BLOQUEADO e SB-92 PARCIAL.
  - Reconferido 10/12/2026: nada mudou (flag ainda `true`, gate ainda só nas ações de e-mail). SB-91 continua BLOQUEADO (dependência "Joaquim", decisão de produto); SB-92 continua PARCIAL (smoke real exige Bearer JWT de produção e RPC do CRM externo/Singu, credenciais que esta sessão não tem). Decisão do dono: fechar SB-91/SB-92 e decidir se a edge deve reler a flag em todas as ações (arquitetura).
- **Prioridade**: P2
- **Anexo**: 04 · **Seção**: 3.3 Sidebar "Detalhes do Contato" em 3 seções (02/10)

## Descrição e origem

Impacto de ligar a flag.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.3 Sidebar "Detalhes do Contato" em 3 seções (02/10)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: flag-impacto.md
- **Existe hoje** (evidência da auditoria): ausente
- **Falta**: —
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Ligar a flag sem mapa de efeitos

## Dependências

Nenhuma registrada.

## Critério de aceite

- flag-impacto.md
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).