# E14 — Rotação do token de instância

- **Estado**: NÃO IMPLEMENTADO
- **Prioridade**: P2
- **Anexo**: 05 · **Seção**: 3.7 Multi-conexão Evolution GO (50)

## Descrição e origem

Rotação do token de instância.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.7 Multi-conexão Evolution GO (50)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Ação rotate-instance-token
- **Existe hoje** (evidência da auditoria): Só existe bootstrap-instance-token (evolution-api/index.ts:255)
- **Falta**: Rotação (reverificado 10/12/2026 — confirmado: evolution-api/index.ts só tem bootstrap-instance-token (migra secret legado) e sync-instance-token (copia token já existente da GO) — nenhuma action gera credencial nova. Não está confirmado se a Evolution GO (fork Go) expõe algum endpoint de rotação, e tentar sem essa confirmação arrisca 404/405 em produção ou, pior, deslogar a sessão WhatsApp ativa. AGENTS.md: rotação de credencial é decisão do dono.)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

functions, integrações

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Token vazado não pode ser trocado pela UI

## Dependências

Nenhuma registrada.

## Critério de aceite

- Ação rotate-instance-token
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).