# E43 — Remover ações que a GO não tem

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3495
  - As 4 entradas que a Evolution GO nunca atende somem depois do primeiro `notSupported` da Edge (o front não sabe o provedor): "Mensagens temporárias" no menu do grupo, "Ver convite" (entra direto com o código), o botão Enviar dos templates e a aba Presença das configurações da conexão. A marca fica em `src/hooks/evolution/useUnsupportedActions.ts` (global por ação, sessionStorage da aba).
  - Apagado o `src/components/inbox/MessageContextActions.tsx` (código morto, só os testes dele o montavam) e os 2 testes; `hover-actions-a11y.test.tsx` passou de 21 para 20 pontos e o baseline do ESLint perdeu as entradas do arquivo.
  - Fora: a primeira tentativa de cada ação ainda mostra o aviso (sem flag de provedor no front); as ~45 ações do levantamento original já tinham saído antes (IntegrationsPanel, wrappers GO-10, histórico, campos de configuração); o comentário da edge `evolution-api/index.ts:1522` que cita o componente apagado ficou (mexer na edge força deploy).
- **Prioridade**: P1
- **Anexo**: 05 · **Seção**: 3.7 Multi-conexão Evolution GO (50)

## Descrição e origem

Remover ações que a GO não tem.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.7 Multi-conexão Evolution GO (50)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Limpar ~45 ações
- **Existe hoje** (evidência da auditoria): Ainda roteadas e oferecidas na UI (ver 3.8)
- **Falta**: Remover ou esconder
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Botões que falham

## Dependências

Nenhuma registrada.

## Critério de aceite

- Limpar ~45 ações
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3495) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3495
