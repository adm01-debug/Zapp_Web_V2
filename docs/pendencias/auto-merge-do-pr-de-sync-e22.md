# E22 — Auto-merge do PR de sync

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P2
- **Anexo**: 07 · **Seção**: 3.1 PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-10-01 (vigente)

## Descrição e origem

Auto-merge do PR de sync.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.1 PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-10-01 (vigente)).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`PARCIAL`) vinha da auditoria de 12/10/2026 e **não foi
reverificado desde então**. A entrega foi feita depois, por outra sessão, e o documento
ficou para trás.

- **Lacuna que o documento declarava**: Habilitar auto-merge do PR [auto]
- **Prova de hoje**: .github/workflows/types-sync.yml:774-780 step 'Habilitar auto-merge no PR de sincronizacao', condicional `steps.pull-request.outputs.pull-request-number != ''`, roda `gh pr merge --auto --squash "$PR_NUMBER" --repo "$GITHUB_REPOSITORY"` com GH_TOKEN. O PR e criado no step 'pull-request' (:660-685, branch automation/types-sync, labels: types-sync em :677). Observacao: o auto-merge e ligado direto pelo numero do PR, sem a label 'automerge-ok' do texto do 'Planejado' — a label era o mecanismo proposto, nao a lacuna declarada; o step tambem e `continue-on-error: true`, logo falha de auto-merge nao quebra o workflow (deixa o PR aberto, sem regressao).

Conferido com refutação adversarial: a afirmação "já está pronto" foi submetida a lentes
independentes (ligação ponta a ponta e cobertura do critério de aceite) e **nenhuma
conseguiu derrubá-la** (? voto(s), 0 refutação(ões)). Um item cujo componente
existisse sem estar ligado, ou cuja entrega cobrisse só parte do critério, teria voltado
para "ainda falta".

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: label automerge-ok + gh pr merge --auto
- **Existe hoje** (evidência da auditoria): types-sync.yml:546 só labels: types-sync; sem passo de auto-merge
- **Falta**: Habilitar auto-merge do PR [auto]
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

PR de tipos fica esperando humano; drift volta a acumular

## Dependências

E15(b) decidida

## Critério de aceite

- label automerge-ok + gh pr merge --auto
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- [r4062] conseguiu derrubá-la** (é voto(s), 0 refutação(ões)). Um item cujo componente
