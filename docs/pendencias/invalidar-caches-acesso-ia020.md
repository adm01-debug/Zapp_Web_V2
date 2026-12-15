# IA-020 — Invalidar caches/acesso

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3502
  - `useAuth.tsx`: SIGNED_IN de outro usuário sem SIGNED_OUT remove consultas inativas, reseta as ativas e limpa rascunhos/fila offline do anterior; um assinante único do QueryCache detecta mudança no conjunto de papéis (`['user-roles', id]`) e descarta os resultados lidos com o acesso anterior (papéis e boot ficam; boot revalidado quando a mudança não veio dele).
  - `useUserRole.ts`: papéis voltam a ser relidos no foco (respeitando o staleTime de 5 min).
  - Fora: aviso em tempo real de troca de papel (realtime em `user_roles` exigiria publication/DDL) — a troca aparece no próximo foco depois do staleTime. Incluir o usuário nas chaves de `useRecentAnalyses.ts` ficou de fora (a troca de usuário já limpa o cache; o arquivo está na PR aberta #3499).
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Invalidar caches/acesso.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Limpar resultados ao trocar usuário/papel
- **Existe hoje** (evidência da auditoria): queryClient.clear() no logout (src/hooks/auth/useAuth.tsx:145); chaves sem usuário (useRecentAnalyses.ts:22), nada ao perder papel
- **Falta**: Revalidar na troca de papel
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

RLS/permissões, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Dado de outra identidade pode reaparecer na sessão

## Dependências

Nenhuma registrada.

## Critério de aceite

- Limpar resultados ao trocar usuário/papel
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3502) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3502
