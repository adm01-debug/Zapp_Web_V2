# X111 — Tela 03 com rota e breadcrumb
- **Estado**: PARCIAL
- **Em andamento**: PR #3899 (trata deste item; conferir o estado antes de refazer)
- **Prioridade**: P3
- **Anexo**: 01 · **Seção**: 3.10 Talk X — Fase 9 · Segmentos (X099–X117: 1 concluído, 18 pendentes)
## Descrição e origem
Tela 03 com rota e breadcrumb.
> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.10 Talk X — Fase 9 · Segmentos (X099–X117: 1 concluído, 18 pendentes)).
## Estado real conferido
- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Rota própria
- **Existe hoje** (evidência da auditoria): Construtor inline em TalkXSegments.tsx
- **Falta**: Rota
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
## Implementação — 13/12/2026
- **Gap da auditoria (12/10)**: "Construtor inline em TalkXSegments.tsx" — sem rota própria, o link do segmento não abria.
- **Hoje**: `src/components/talkx/segments/talkxSegmentsRoute.ts:38` (`parseTalkXSegmentsRoute`) + `:85`/`:103`/`:107` (formatar/gravar) dão rota ao construtor; `src/components/talkx/TalkXSegments.tsx:90` e `:133` sincronizam a tela com o endereço. O breadcrumb do módulo (`src/components/talkx/TalkXView.tsx`, `moduleTrail`) rotula a trilha a partir de `?tab=segments`.
- **Teste que prova**: `src/components/talkx/__tests__/talkxSegmentsRoute.test.ts`.
## Camadas afetadas
UI
## Regras de negócio aplicáveis
Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.
## Raio de impacto
—
## Dependências
Nenhuma registrada.
## Critério de aceite
- Rota própria
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
<!-- origem 3970 --> - **Em andamento**: PR #3899 (trata deste item; conferir o estado antes de refazer)
<!-- origem 4080 --> - **Estado**: ENTREGUE (12/12/2026)
<!-- origem 4080 --> - **Planejado**: Rota própria + breadcrumb do construtor de segmentos
<!-- origem 4080 --> - **Existe hoje**: rota em `TalkXSegments.tsx:60` (`parseTalkXSegmentsRoute`), `:90,94` (`openBuilder`/`closeBuilder`), `:133,144` (sincronização com a URL) e `:267-281` (leitura/escrita dos parâmetros).
<!-- origem 4080 --> - **Breadcrumb**: `TalkXView.tsx:642` (`ModuleBreadcrumb`) e `:661-663` (`ModuleHeader breadcrumb`); componente em `kit/primitives.tsx:46`.
<!-- origem 4080 --> - **Verificação byte-a-byte**: feita em 12/12/2026 — o construtor deixou de ser inline: tem rota própria e trilha no cabeçalho; nada pendente.
<!-- origem 4080 --> ## Histórico
<!-- origem 4080 --> - **12/12/2026** — Fechado ENTREGUE com verificação byte-a-byte no código de `origin/main`.
- **Estado**: ENTREGUE em 13/12/2026
- **Estado**: ENTREGUE (12/12/2026)
- **Planejado**: Rota própria + breadcrumb do construtor de segmentos
- **Existe hoje**: rota em `TalkXSegments.tsx:60` (`parseTalkXSegmentsRoute`), `:90,94` (`openBuilder`/`closeBuilder`), `:133,144` (sincronização com a URL) e `:267-281` (leitura/escrita dos parâmetros).
- **Breadcrumb**: `TalkXView.tsx:642` (`ModuleBreadcrumb`) e `:661-663` (`ModuleHeader breadcrumb`); componente em `kit/primitives.tsx:46`.
- **Verificação byte-a-byte**: feita em 12/12/2026 — o construtor deixou de ser inline: tem rota própria e trilha no cabeçalho; nada pendente.
## Histórico
- **12/12/2026** — Fechado ENTREGUE com verificação byte-a-byte no código de `origin/main`.
<!-- origem 3963 --> - **Estado**: PARCIAL
<!-- origem 3963 --> - **Planejado**: Rota própria
<!-- origem 3963 --> - **Existe hoje** (evidência da auditoria): Construtor inline em TalkXSegments.tsx
<!-- origem 3963 --> - **Falta**: Rota
<!-- origem 3963 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
