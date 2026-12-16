# IA-186 — E2E do percurso de IA

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3509
  - `e2e/ia-percurso.spec.ts`: abre a conversa, pede sugestão no menu "Mais" do compositor, aplica, envia (confere `p_content` do `enqueue_outbound_message` e o `messageId` do `message-delivery`), roda a análise no painel "Visão" e confere o item na aba Histórico; mais 2 casos de falha (429 e 500) que avisam e não preenchem nem enviam.
  - Sessão falsa + backend mockado + rede real barrada (conferida no `afterEach`); rodado localmente 6/6 com `--project=chromium-authenticated --no-deps --repeat-each=2`.
  - Fora: a versão contra o backend real de IA continua dependendo de IA-010 (ambiente de ensaio, com o dono).
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

E2E do percurso de IA.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Gerar→aplicar→enviar→histórico
- **Existe hoje** (evidência da auditoria): Nenhum spec de IA em e2e/
- **Falta**: Specs
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Regressão de IA só aparece em produção

## Dependências

IA-010

## Critério de aceite

- Gerar→aplicar→enviar→histórico
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3509) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3509
