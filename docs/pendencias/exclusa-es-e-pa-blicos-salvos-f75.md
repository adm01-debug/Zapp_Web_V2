# F75 — Exclusões e públicos salvos

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR 3514
  Região 01 do Multiplix: lista os públicos salvos do próprio dono (loading/erro/vazio), "Aplicar" (via `audience.apply`, mandando as exclusões) une as empresas à seleção respeitando o teto de 10.000, e "Salvar público" (só admin/supervisor) grava lista (empresas marcadas) ou regra (filtros da última busca). Cada linha tem "Excluir"/"Incluir de novo"; excluída não volta por "selecionar todos", público aplicado nem vai no disparo.
  Renomear e excluir público salvo (dono + admin/supervisor, exclusão com confirmação): adicionados em 25/12/2026. Fora: públicos compartilhados por papel (a edge só aplica os do dono) e persistir exclusões entre sessões. Deploy da edge com `audience.save/apply`: NÃO VERIFICADO nesta PR.
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.19 Multiplix — plano de finalização (F01–F100)

## Descrição e origem

Exclusões e públicos salvos.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.19 Multiplix — plano de finalização (F01–F100)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Salvar/aplicar público
- **Existe hoje** (evidência da auditoria): multiplix_audiences sem UI
- **Falta**: UI
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Refazer filtro a cada disparo

## Dependências

Nenhuma registrada.

## Critério de aceite

- Salvar/aplicar público
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR 3514
