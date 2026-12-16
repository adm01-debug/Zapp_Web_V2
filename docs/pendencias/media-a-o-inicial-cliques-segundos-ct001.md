# CT-001 — Medição inicial cliques/segundos

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR 3516
  - Spec `e2e/contatos-linha-de-base-jornada1.spec.ts` (projeto `chromium-contatos-linha-de-base`, deslogado e com backend mockado) mede Contatos → conversa aberta em 360 e 1280 px. Linha de base medida em 01/12/2026: rota card = 1 clique + 1 busca digitada; rota ficha = 2 cliques + 1 busca; da busca à conversa (`msJornada`) 2,4–3,1 s; com o recarregar da página no Vite de desenvolvimento (`ms`) 16,5–18,3 s.
  - Ressalva: tempo de interface com backend mockado e servidor de desenvolvimento; não inclui rede real nem o bundle de produção. É piso, não o tempo do vendedor em produção.
  - Fora: a spec não roda no CI de PR (entrar no `ci.yml` é mudança de workflow, do dono) e não afirma a meta 3 cliques / 5 s.
- **Prioridade**: P2
- **Anexo**: 04 · **Seção**: 3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)

## Descrição e origem

Medição inicial cliques/segundos.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Linha de base "3 cliques/5 s"
- **Existe hoje** (evidência da auditoria): nada encontrado
- **Falta**: Medir antes de mudar
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Sem baseline, não há como provar ganho

## Dependências

Nenhuma registrada.

## Critério de aceite

- Linha de base "3 cliques/5 s"
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR 3516
