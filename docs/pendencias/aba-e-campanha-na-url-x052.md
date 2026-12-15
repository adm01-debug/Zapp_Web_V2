# X052 — Aba e campanha na URL

- **Estado**: ENTREGUE (reverificado em 12/12/2026)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.6 Talk X — Fase 5 · Kit, estados, modais, navegação (X042–X056: 6 concluídos, 9 pendentes)

## Descrição e origem

Aba e campanha na URL.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.6 Talk X — Fase 5 · Kit, estados, modais, navegação (X042–X056: 6 concluídos, 9 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: talkxRoute com campaign=<id> ? **entregue** em 28/11/2026
- **Existe hoje** (evidência da auditoria): talkxTabRoute.ts (aba/sub) e talkxWizardRoute.ts; monitor/agendada/andamento só em useState (TalkXView.tsx:50-52)
- **Falta**: ?
- **Verificação byte-a-byte**: feita em 12/12/2026 — `talkxRoute.ts:103,113` lê e grava `?campaign=`; `TalkXView.tsx:187-210` abre a tela da campanha a partir do endereço ao montar e `:314-331` (`writeScreenRoute`) grava `?campaign=&screen=` (e `?tab=monitor` no Monitor) tanto por push (abrir) como por replace (transição). Recarregar a página segura a tela; voltar retorna à lista.

## Camadas afetadas

banco, UI, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Link de campanha não abre; recarregar volta à lista

## Dependências

Nenhuma registrada.

## Critério de aceite

- talkxRoute com campaign=<id>
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Histórico

- 12/12/2026 — `?campaign=` com a tela de acompanhamento conferido no código (item já estava pronto).

<!-- recuperado de r4062 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
- **Estado**: Já PRONTO
- **Planejado**: talkxRoute com campaign=<id> é **entregue** em 28/11/2026
- **Falta**: é

<!-- recuperado de r4080 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
- **Estado**: ENTREGUE (reverificado em 12/12/2026)
- **Verificação byte-a-byte**: feita em 12/12/2026 — `talkxRoute.ts:103,113` lê e grava `?campaign=`; `TalkXView.tsx:187-210` abre a tela da campanha a partir do endereço ao montar e `:314-331` (`writeScreenRoute`) grava `?campaign=&screen=` (e `?tab=monitor` no Monitor) tanto por push (abrir) como por replace (transição). Recarregar a página segura a tela; voltar retorna à lista.
## Histórico
- 12/12/2026 — `?campaign=` com a tela de acompanhamento conferido no código (item já estava pronto).
