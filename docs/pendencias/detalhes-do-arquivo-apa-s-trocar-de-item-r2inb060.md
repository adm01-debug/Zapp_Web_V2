# R2-INB-060 — Detalhes do arquivo após trocar de item

- **Estado**: ENTREGUE — IMPLEMENTADO (10/12/2026) — reverificado nesta sessão
- **Prioridade**: P2
- **Anexo**: 06 · **Seção**: 3.11 Reauditoria Inbox R2-INB (64 achados, 03/10) — funcionalidades que viraram "retirada honesta"

## Descrição e origem

Detalhes do arquivo após trocar de item.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/06-inbox-arquivos-design.md` (3.11 Reauditoria Inbox R2-INB (64 achados, 03/10) — funcionalidades que viraram "retirada honesta").

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Reset do erro de imagem por item
- **Existe hoje** (evidência da auditoria): FileDetailPanel.tsx:26 useState(false) sem reset; FilesTab.tsx:448 e :456 sem key por item
- **Falta**: Nada — reverificado em 10/12/2026 (resistiu a refutacao adversarial): src/components/inbox/tabs/FileDetailPanel.tsx:65-70 — comentário cita literalmente "R2-INB-060" e troca o antigo `useState(false)` solto por `const [failedUrl, setFailedUrl] = useState&lt;string | null&gt;(null); const hasError = displayUrl !== '' &amp;&amp; failedUrl ===…
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Ao clicar em outro arquivo a prévia aparece quebrada

## Dependências

Nenhuma registrada.

## Critério de aceite

- Reset do erro de imagem por item
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (10/12/2026) — reverificado nesta sessão
