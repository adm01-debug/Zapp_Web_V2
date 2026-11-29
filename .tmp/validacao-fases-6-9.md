# Validação FASES 6-9 (Z136-Z200)

## Tabela de Classificação

| Z | Status | Evidência |
|---|--------|-----------|
| **FASE 6 — E2E (Z136-Z146)** | | |
| Z136 | PARCIAL | e2e-logado.yml existe e foi limpo (commit `8cdfd5373a` "limpeza do E2E logado sem a chave mestra do banco"), mas diagnóstico formal da suíte não documentado como entrega separada |
| Z137 | PARCIAL | Correções aplicadas no e2e-logado.yml (commit `8cdfd5373a`), mas nem todos os achados da Z136 podem ter sido endereçados |
| Z138 | NAO IMPLEMENTADO | Nenhuma evidência de remoção dos 20 sleeps fixos e retry por sleep do auth.setup |
| Z139 | PARCIAL | SUPABASE_SERVICE_ROLE_KEY ainda presente em e2e-logado.yml (linhas 252-260) mas guardado com check de existência do secret — não removido de verdade |
| Z140 | NAO IMPLEMENTADO | Nenhum GitHub environment configurado para E2E; blocos `env:` no YAML são variáveis de job, não environments do GitHub |
| Z141 | NAO IMPLEMENTADO | Nenhuma evidência de apontar E2E para banco local |
| Z142 | NAO IMPLEMENTADO | Nenhuma evidência de falha explícita quando fixture de produção não existir |
| Z143 | NAO IMPLEMENTADO | 21 `test.skip` ainda presentes em e2e/*.spec.ts (catalog, onboarding-tour, contacts-views, quick-controls, files-tab, inbox-contact-sidebar, email-link-contato, inbox-sidebar-topo, talkx-visual) |
| Z144 | NAO IMPLEMENTADO | Nenhuma evidência de correção do teste autoanulável do tour |
| Z145 | NAO IMPLEMENTADO | Nenhum job E2E configurado para rodar em pull requests |
| Z146 | NAO IMPLEMENTADO | Nenhuma evidência de ligar ou remover os 10 projetos Playwright nunca invocados |
| **FASE 6 — Guards CI (Z149-Z157)** | | |
| Z149 | IMPLEMENTADO | `bun run test:contracts` presente em .github/workflows/ci.yml:249 |
| Z150 | IMPLEMENTADO | `node scripts/ci/check-test-inventory.mjs` presente em ci.yml:192 |
| Z151 | IMPLEMENTADO | `node --test scripts/ci/*.unit.mjs scripts/edge-deploy/*.unit.mjs` presente em ci.yml:101 |
| Z152 | NAO IMPLEMENTADO | Nenhum passo de eslint no CI; lint-ratchet.mjs existe mas é verificação de regressão, não execução completa do lint |
| Z153 | IMPLEMENTADO | `node scripts/ci/check-bundle-secrets.mjs` presente em ci.yml:322, após o build |
| Z154 | NAO IMPLEMENTADO | `bun audit` usa `--audit-level=low` (não `high` como exigido); CodeQL roda em workflow separado sem filtro de paths para PR |
| Z155 | IMPLEMENTADO | `node scripts/ci/render-workflow-docs.mjs --check` presente em ci.yml:157 |
| Z156 | NAO IMPLEMENTADO | Arquivo `.github/workflows/notifica-falha-main.yml` não existe no workspace |
| Z157 | NAO IMPLEMENTADO | Nenhuma evidência de inventário dos 12 guards órfãos documentado |
| **FASE 6 — Cobertura (Z158-Z160)** | | |
| Z158 | IMPLEMENTADO | vitest.config.ts tem cobertura configurada com `include: ['src/**']` e thresholds (lines 34-37: lines 36%, statements 35%, functions 43%, branches 31%) |
| Z159 | PARCIAL | Thresholds de cobertura existem mas estão baixos (36% lines, 31% branches); nenhuma evidência de re-medição e subida dos pisos |
| Z160 | PARCIAL | Infraestrutura de cobertura existe mas nenhuma evidência de cobertura dos 3 módulos críticos específicos |
| **FASE 7 — Processo (Z161-Z175)** | | |
| Z161 | NAO IMPLEMENTADO | 130 `it.fails` ainda no codebase; não convertidos em issues |
| Z162-Z164 | NAO IMPLEMENTADO | `it.fails` ainda presentes, não corrigidos por severidade |
| Z165 | NAO IMPLEMENTADO | `it.todo` e `test.fixme` ainda presentes sem prazo/dono atribuído |
| Z166 | NAO IMPLEMENTADO | Nenhuma evidência de migração de listas de pendência para issue tracker |
| Z167 | NAO IMPLEMENTADO | `check-quarantine.mjs` existe mas não está integrado ao CI (não aparece em ci.yml) |
| Z168 | NAO IMPLEMENTADO | Nenhuma evidência de check de sobreposição de PRs no CI |
| Z169 | NAO IMPLEMENTADO | Nenhuma evidência de preservação de identidade de sessão no squash |
| Z170 | NAO IMPLEMENTADO | Nenhuma evidência de publicação das métricas "conserto de conserto" e "flaky" |
| Z171 | NAO IMPLEMENTADO | [JOAQUIM] Decisão do portador, não executável por agente |
| Z172 | NAO IMPLEMENTADO | Nenhuma evidência de exigência de PR dedicado para exclusão de workflow |
| Z173 | NAO IMPLEMENTADO | Nenhuma evidência de exigência de re-run do CI após resolução de conflito |
| Z174 | NAO IMPLEMENTADO | `scripts/ci/next-adr.mjs` não existe no workspace |
| Z175 | NAO IMPLEMENTADO | [JOAQUIM] Decisão do portador, não executável por agente |
| **FASE 8 — Documentação (Z176-Z190)** | | |
| Z176 | IMPLEMENTADO | Plano marca com ✔; tabela "Perímetro do GitHub" reescrita |
| Z177 | IMPLEMENTADO | Inventário de workflows gerado por `render-workflow-docs.mjs` em docs/ci/README.md |
| Z178 | PARCIAL | deploy-functions.yml existe; sem evidência de correção específica da seção de deploy |
| Z179 | NAO IMPLEMENTADO | Nenhuma evidência de atualização da cadência do db-live-guard |
| Z180 | NAO IMPLEMENTADO | Nenhuma evidência de resolução da contradição sobre DDL em produção |
| Z181 | NAO IMPLEMENTADO | Nenhuma evidência de movimentação de blocos HISTÓRICO/SUPERADO/REVOGADO para docs/adr/ |
| Z182 | NAO IMPLEMENTADO | Nenhuma evidência de atualização do rodapé do CLAUDE.md |
| Z183 | IMPLEMENTADO | `check-test-inventory.mjs` gera inventário de testes por script |
| Z184 | NAO IMPLEMENTADO | Nenhuma evidência de cabeçalho `status:` obrigatório em todos os PLANO_* |
| Z185 | NAO IMPLEMENTADO | Nenhuma evidência de consolidação das 5 cópias datadas do plano de CI |
| Z186 | NAO IMPLEMENTADO | Nenhuma evidência de resolução de duplicatas explícitas de plano |
| Z187 | NAO IMPLEMENTADO | Nenhuma evidência de conversão de decisões revertidas em ADR |
| Z188 | NAO IMPLEMENTADO | Nenhuma evidência de movimentação de provas de auditoria para artifacts |
| Z189 | NAO IMPLEMENTADO | Nenhuma evidência de geração de status dos planos a partir de dados |
| Z190 | NAO IMPLEMENTADO | Nenhuma evidência de registro das 3 lições que custaram 9+ commits cada |
| **FASE 9 — Fechamento (Z191-Z200)** | | |
| Z191 | NAO IMPLEMENTADO | Não é possível verificar status de CI verde em 6 workflows com 3 pushes consecutivos a partir do workspace |
| Z192 | PARCIAL | Scripts existem (check-migration-drift.mjs, supabase-usage-guard.mjs, check-triple-parity.mjs) e estão referenciados em ci.yml/db-guard.yml; não confirmado exit 0 com baseline vazio |
| Z193 | NAO IMPLEMENTADO | Nenhuma evidência de anon sem privilégios de escrita confirmado ao vivo e travado por teste |
| Z194 | IMPLEMENTADO | `deno check` e `deno test` presentes em ci.yml (linhas 87-96) rodando em PR |
| Z195 | NAO IMPLEMENTADO | Nenhuma evidência de paridade arquivos↔ledger com md5 de prefixos |
| Z196 | PARCIAL | Cobertura configurada para src/** mas thresholds não re-medidos e não subidos (Z159 incompleto) |
| Z197 | PARCIAL | 0 `test.skip` em scripts/ci/*.unit.mjs confirmado; porém 21 `test.skip` em e2e/*.spec.ts e projetos Playwright não invocados ainda existem |
| Z198 | NAO IMPLEMENTADO | Nenhuma evidência de CLAUDE.md verificado item a item contra a tabela de §1.2 |
| Z199 | NAO IMPLEMENTADO | Métrica "conserto de conserto" em 77% (acima do limite de 40%) |
| Z200 | NAO IMPLEMENTADO | [JOAQUIM] Decisão do portador, não executável por agente; planos novos acima de 50 etapas ainda permitidos |

## Resumo

| Status | Count |
|--------|-------|
| IMPLEMENTADO | 10 |
| PARCIAL | 8 |
| NAO IMPLEMENTADO | 27 |
| [JOAQUIM] (requer decisão humana) | 3 |

## Notas

- Z171, Z175, Z200 são marcados [JOAQUIM] no plano e não são executáveis por agente.
- Z139 é PARCIAL porque a service role key foi guardada com check de existência, mas não removida de verdade.
- Z154 falha em dois pontos: bun audit usa `--audit-level=low` (não `high`) e CodeQL não roda em PR com filtro de paths.
- Z156 é NAO IMPLEMENTADO porque o arquivo `notifica-falha-main.yml` não existe.
- Z161-Z164 são NAO IMPLEMENTADO porque os 130 `it.fails` continuam no codebase sem conversão para issues.
- Z194 é IMPLEMENTADO porque `deno check` + `deno test` estão em ci.yml rodando em PR.
- Z197 é PARCIAL porque a parte de CI unit tests está OK (0 test.skip) mas a parte de e2e/Playwright não.
