# IA-079 — Erros silenciosos das ferramentas

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3506
  - Copiloto do Supervisor: falha ao ler filas/agentes/mensagens não chama a IA com zeros; erro do ai-proxy ou resposta vazia viram erro (texto destrutivo com role=alert + toast), não insight neutro.
  - Sugestões de IA: resposta 200 sem lista de sugestões vira erro (toast destrutivo, tom restaurado), como proteção extra ao 502 que o servidor já devolve.
  - Fora: o detector de objeções já tratava erro/vazio (useObjectionDetector) e não foi tocado; outras ferramentas de IA não listadas no item não foram revisadas aqui.
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Erros silenciosos das ferramentas.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Erro não vira "nenhuma objeção"
- **Existe hoje** (evidência da auditoria): Correções pontuais (AIAutoTagsConfig, AIProviderHealthPanel)
- **Falta**: Revisar cada ferramenta
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Falha parece "nada encontrado"

## Dependências

Nenhuma registrada.

## Critério de aceite

- Erro não vira "nenhuma objeção"
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3506) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3506
