# X002 — Placar automático do V4

- **Estado**: ENTREGUE — placar automático gerado e conferido pelo CI
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.1 Talk X — Fase 0 · Régua e governança (X001–X005: 2 concluídos, 3 pendentes)

## Descrição e origem

Placar automático do V4.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.1 Talk X — Fase 0 · Régua e governança (X001–X005: 2 concluídos, 3 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: Placar de etapas e elementos que acompanha as entregas
- **Existe hoje** (evidência da auditoria): scripts/talkx/v4-status.mjs:6-22 só conta DONE_VERIFIED de P046.json (03/10); docs/talkx/v4/STATUS.md diz 2/200 e 217/1.135
- **Falta**: nada
- **Verificação byte-a-byte**: conferido em 13/12/2026 — `scripts/talkx/v4-status.mjs` lê `docs/talkx/v4/etapas.json`, o inventário (`T<tela>-<seq>`) e o estado verificado de `docs/reconciliation/tasks/P046.json` (1,4 MB, atualizado 12/12/2026); gera `docs/talkx/v4/STATUS.md`. Rodado agora: `node scripts/talkx/v4-status.mjs --check` → **"STATUS.md confere: 2/200 etapas, 217/1135 elementos"**. CI: `.github/workflows/ci.yml:196` roda o `--check --ref HEAD` e `.github/workflows/talkx-status-regen.yml` regenera o arquivo.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

O dono vê progresso travado e subestimado; ninguém sabe o que de fato andou

## Dependências

reauditoria

## Critério de aceite

- Placar de etapas e elementos que acompanha as entregas
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conclusão da conferência (13/12/2026)

O "placar automático" existe e é conferido pelo CI — inclusive apontando honestamente o que ainda não
está concluído: **50 etapas com marcador histórico de entrega (commit `(X<NNN>)`) que não têm
`DONE_VERIFIED`** na avaliação verificada, e por isso não contam. A fonte é `P046.json`, atualizada
12/12/2026, não mais 03/10. O que resta não é código: é reavaliar essas 50 etapas e marcar cada uma
`DONE_VERIFIED` só depois de conferir a entrega.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: DIVERGENTE
<!-- origem 3844 --> - **Falta**: Reauditar P046 ou mudar a fonte; hoje nada entregue depois de 03/10 conta
<!-- origem 3844 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3963 --> - **Estado**: DIVERGENTE
<!-- origem 3963 --> - **Falta**: Reauditar P046 ou mudar a fonte; hoje nada entregue depois de 03/10 conta
<!-- origem 3963 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
