- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK formato 0s;OK tipos 39s;OK lint 1s;OK migrations 0s

## FATOS MEDIDOS PELO FECHAR (19/10 19:32, gerados por máquina: valem mais que números escritos à mão)
```
 .../RELATORIO_VALIDACAO_200_ETAPAS_2026-10-19.md   | 213 +++++++++++++++++++++
 1 file changed, 213 insertions(+)
```
- Nenhum arquivo de teste alterado neste cartão
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — padrão sensível: padrão:\b(it|describe|test), padrão:\bREVOKE\b, padrão:rateLimit|rate_limit, padrão:search_path, padrão:service_role|SERVICE

## Descrição

Relatório de validação exaustiva do plano de auditoria dos 500 commits (Z001–Z200):
cada etapa classificada como implementada, parcial ou não implementada com evidência
(arquivo:linha ou commit), medida contra a `origin/main` em 2026-10-19.
Resultado: 40 implementadas (20%), 34 parciais (17%), 123 não implementadas (61,5%)
e 3 aguardando decisão do Joaquim. Nenhum código foi alterado — só o relatório.

## Tipo de Mudança

- [x] 📚 Documentação

## Plano

- Plano do Claude: não há — tarefa direta do Joaquim (revisar o plano de auditoria e validar implementação das 200 etapas).
- Passos executados:
  - workspace aberto via `hermes-tarefa-iniciar`, plano extraído de `origin/main`
  - 8 subagentes em 2 levas validaram Z001–Z020, Z021–Z065, Z066–Z085, Z086–Z110, Z111–Z135, Z136–Z200
  - executor re-mediu pontos divergentes (`playwright.config.ts`, `ci.yml`, `e2e/`, workflows) e corrigiu 7 classificações com prova
  - consolidação em `docs/audits/RELATORIO_VALIDACAO_200_ETAPAS_2026-10-19.md`
- Divergências do plano: não se aplica (sem plano do Claude).

## Banco de dados

Teste fora de produção: não se aplica.

nenhuma mudança.

## Rollback

não se aplica (só adiciona 1 arquivo .md).

## Testes Realizados

- [ ] typecheck: não se aplica (docs-only, nenhum .ts tocado)
- [ ] lint: não se aplica (docs-only)
- [ ] build: não se aplica (docs-only)
- [ ] testes unitários: não se aplica
- [ ] db:guard / contrato de migrations: não se aplica
- [ ] prova red-first / mutation do teste novo: não se aplica

## Checklist

- [x] Código segue o padrão do projeto (AGENTS.md / CLAUDE.md lidos)
- [x] Self-review realizado no diff completo (`git diff origin/main...HEAD`)
- [x] Sem console.log ou debug code
- [x] Sem secrets/credenciais hardcoded
- [x] Tipos TypeScript corretos
- [x] RLS policies consideradas (se DB)
- [x] Documentação atualizada (se necessário)
- [x] Hooks de pre-commit/pre-push passaram sem `--no-verify`

## Achados fora do escopo (NÃO corrigidos)

- `playwright.config.ts:137` — `testIgnore` do catch-all não exclui `email-navy-visual.spec.ts` (roda com sessão real) nem inclui as órfãs de a11y (vira tarefa separada).
- Correções prontas nos branches não mergeados `claude/fix-z011bc-*` e `claude/fix-z017-z020-*` (vira tarefa separada: merge ou reexecução).
- 51 skips/fixme em `e2e/` e 130 `it.fails` no codebase (tarefas separadas já previstas no próprio plano: Z143, Z161–Z164).

## Notas para Reviewer

- Este PR valida, não executa: nenhuma das 200 etapas foi implementada aqui.
- 7 classificações dos subagentes foram corrigidas pelo executor com prova no relatório (seção "Correções aplicadas"), incluindo Z145 (E2E em PR existe — `ci.yml:249-305`) e Z146 (3 órfãos medidos, não 10).
- Decisões do executor: Z084 rebaixado para PARCIAL (conflito com evidência de Z139); contagens refeitas por linha onde o resumo do subagente divergia das próprias linhas.
