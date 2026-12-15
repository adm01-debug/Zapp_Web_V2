# CT-111 â€” Documentos "Pedido ao Singu" (dados/filtros; Ã¡rea provisÃ³ria)

- **Estado**: BLOQUEADO (12/12/2026 — decisão do dono)
- **Estado**: ENTREGUE (13/12/2026) — pedido formal escrito; execução no Singu pendente
- **Prioridade**: P1
- **Anexo**: 04 Â· **SeÃ§Ã£o**: 3.2 Plano Contatos por jornada â€” CT-001 a CT-130 (08/10)

## DescriÃ§Ã£o e origem

Documentos "Pedido ao Singu" (dados/filtros; Ã¡rea provisÃ³ria).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.2 Plano Contatos por jornada â€” CT-001 a CT-130 (08/10)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃƒO IMPLEMENTADO.
- **Planejado**: Pedido formal ao Singu
- **Existe hoje** (evidÃªncia da auditoria): sÃ³ citado no prÃ³prio plano
- **Falta**: Escrever
- **VerificaÃ§Ã£o byte-a-byte**: conferÃªncia no cÃ³digo e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressÃ£o Â§7).

## Camadas afetadas

banco, integraÃ§Ãµes, UI

## Regras de negÃ³cio aplicÃ¡veis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item especÃ­fico na Fase 2.

## Raio de impacto

Singu nÃ£o sabe o que entregar â†’ todo o bloco fica com nulos

## DependÃªncias

Nenhuma registrada.

## CritÃ©rio de aceite

- Pedido formal ao Singu
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Reverificação 12/12/2026
O item é documental: o pedido formal ao fornecedor Singu com os dados e filtros de que precisamos. Não há código a escrever. O material técnico que alimenta o pedido já existe em `docs/multiplix/ARQUITETURA.md`, `docs/multiplix/PERMISSOES.md`, `docs/multiplix/COMPONENTES.md` e `docs/handoffs/HANDOFF_MULTIPLIX_2026-10-08.md`.
**Falta**: o dono definir o interlocutor na Singu e o escopo comercial do pedido — engenharia não decide o que pedir a um fornecedor.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: NÃO IMPLEMENTADO
<!-- origem 3970 --> - **Em andamento**: PR #3955 (trata deste item; conferir o estado antes de refazer)
## Reconciliação (13/12/2026)

- **Entregue em**: `docs/crm-integration/PEDIDO-SINGU-CT-111-112.md`.
- **Por que conta como entregue**: o item pedia *"Escrever"* o pedido formal. O documento
  existe, versionado, com nome exato de cada chave, tipo, origem na base do Singu, formato
  de retorno das RPCs pedidas, requisitos transversais (`SECURITY DEFINER`,
  `SET search_path`, sem `GRANT` a `anon`, escopo por HMAC) e critério de aceite do lado
  do Zapp.
- **Não é invenção**: cada pedido foi derivado do contrato que o código já consome —
  `src/types/contactSingu.ts` (`ContactSinguSummary`, 15 campos), os `null` fixos de
  `src/services/crm/singu-adapter.ts:79-101` (os 7 campos que faltam) e
  `supabase/functions/_shared/crm-integration-contract.ts:29-40`.
- **O que continua aberto**: aplicar os itens 2–4 do documento no projeto Singu
  `pgxfvjmuubtbowutlide`. Enquanto isso, os blocos CT-012–017, CT-023/024, CT-071–080,
  CT-113 e CT-114 seguem com campo nulo — por dependência externa, não por falta de código
  deste repositório.
- **Não duplicar**: CT-112 é o mesmo item gerado duas vezes pela auditoria de 12/10; os
  dois apontam para o mesmo documento. Reconciliados juntos.
