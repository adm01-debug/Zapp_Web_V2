# X055 — Prancha TalkXKit e matriz tela×estado

- **Estado**: ✅ IMPLEMENTADO (13/12/2026)
- **Prioridade**: P3
- **Anexo**: 01 · **Seção**: 3.6 Talk X — Fase 5 · Kit, estados, modais, navegação (X042–X056: 6 concluídos, 9 pendentes)

## Descrição e origem

Prancha TalkXKit e matriz tela×estado.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.6 Talk X — Fase 5 · Kit, estados, modais, navegação (X042–X056: 6 concluídos, 9 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Prancha de referência
- **Existe hoje** (evidência da auditoria): Nada (sem __dev__/TalkXKit)
- **Falta**: Criar
- **Conferido em 13/12/2026 (`main`)**: a prancha e a matriz existem e são geradas/verificadas — `docs/talkx/ESTADOS.md` (matriz tela × estado com `arquivo:linha` de cada célula), gerado por `scripts/talkx/gen-estados.mjs` com modo `--check` que falha quando o arquivo diverge do código (rodado em 13/12/2026: responde "gen-estados: ESTADOS.md bate com o código"); a prancha vive em `src/components/talkx/__dev__/TalkXKit.tsx` (rota `?view=talkx-kit`, só em DEV ou com `VITE_TALKX_KIT=1`) com o estado forçado por URL em `src/components/talkx/kit/forcedState.ts` (`?talkxState=empty|loading|error|crm|wa|perm`) e teste próprio em `__dev__/__tests__/TalkXKit.test.tsx`. Histórico: commit `f93fad943769` ("prancha de referência TalkXKit, estado forçado por URL e ESTADOS.md (X055)").
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Sem referência visual única

## Dependências

Nenhuma registrada.

## Critério de aceite

- Prancha de referência
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- recuperado de r4080 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
- **Estado**: ✅ IMPLEMENTADO (13/12/2026)
- **Conferido em 13/12/2026 (`main`)**: a prancha e a matriz existem e são geradas/verificadas — `docs/talkx/ESTADOS.md` (matriz tela × estado com `arquivo:linha` de cada célula), gerado por `scripts/talkx/gen-estados.mjs` com modo `--check` que falha quando o arquivo diverge do código (rodado em 13/12/2026: responde "gen-estados: ESTADOS.md bate com o código"); a prancha vive em `src/components/talkx/__dev__/TalkXKit.tsx` (rota `?view=talkx-kit`, só em DEV ou com `VITE_TALKX_KIT=1`) com o estado forçado por URL em `src/components/talkx/kit/forcedState.ts` (`?talkxState=empty|loading|error|crm|wa|perm`) e teste próprio em `__dev__/__tests__/TalkXKit.test.tsx`. Histórico: commit `f93fad943769` ("prancha de referência TalkXKit, estado forçado por URL e ESTADOS.md (X055)").
