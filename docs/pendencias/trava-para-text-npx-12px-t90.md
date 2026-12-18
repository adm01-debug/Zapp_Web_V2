# T90 — Trava para text-[Npx] < 12px

- **Estado**: ✅ IMPLEMENTADO (14/12/2026)
- **Prioridade**: P3
- **Anexo**: 06 · **Seção**: 3.9 Correção de layout (30) e tipografia (100)

## Descrição e origem

Trava para text-[Npx] < 12px.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/06-inbox-arquivos-design.md` (3.9 Correção de layout (30) e tipografia (100)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: regra no guard
- **Existe hoje** (evidência da auditoria): 101 usos de text-[9px] em .tsx; sem trava
- **Falta**: nada - a trava existe e roda no check (`abaixoPiso`, teto 238).
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Legibilidade

## Dependências

E37

## Critério de aceite

- regra no guard
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Verificação — 14/12/2026

- **Trava**: `scripts/qa/medir-tipografia.cjs` conta todo `text-[Npx]` com N < 12 em `abaixoPiso`
  (`MIN_ARBITRARY_PX = 12`) e o `--check` compara com o teto do budget.
- **Provado que pega**: com o budget antigo, `--check` acusa `FALHA abaixoPiso: 238 (teto undefined)`.
- **Estado atual da dívida**: 238 usos em 78 (9px) + 51 (10px) + 109 (11px). Ver `docs/tipografia/baseline-2026-12-13.json`.
- **O que a trava NÃO faz**: baixar o limite de 238 para zero. Isso é a migração de 9px/10px/11px
  para `text-3xs`/`text-2xs`, que muda altura de linha e layout e por isso segue nas fichas T2/T3/T33/T34/T39/T88.
