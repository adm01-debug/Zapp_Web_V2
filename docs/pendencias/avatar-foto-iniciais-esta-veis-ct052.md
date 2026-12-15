# CT-052 — Avatar foto/iniciais estáveis

- **Estado**: PARCIAL
- **Em andamento**: PR #3853 + PR #3899 (trata deste item; conferir o estado antes de refazer)
- **Prioridade**: P3
- **Anexo**: 04 · **Seção**: 3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)

## Descrição e origem

Avatar foto/iniciais estáveis.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Cor estável
- **Existe hoje** (evidência da auditoria): Avatar + iniciais existem
- **Falta**: nada — falso negativo da auditoria (reverificado 12/12/2026).
- **Nota**: a cor estável por pessoa já existe. `src/lib/avatar-colors.ts` (`getAvatarColor`) deriva a paleta do nome por hash determinístico (`hashName` + 8 paletas), então o mesmo contato sai sempre com a mesma cor entre telas e recarregamentos. Usada em 19 arquivos:
  `ContactMapView`, `ContactNotes`, `ContactCompareDialog`, `GreetingBanner`, `RecentActivityCard`, `DashboardTopBar`,
  `TeamHighlightCard`, `DashboardWidgetRenderer`, `CallContactCell`, `SenderAvatar`, `PinnedConversationsStack`,
  `VirtualizedRealtimeList`, `AgentsView`, `fileSenderIdentity` e `ContactAvatar` (vendor promo-tarefas). Foto e iniciais
  (`getInitials`) também são as mesmas funções em todas as telas.
- **Ressalva de produto**: o retrato grande do contato (`ContactPortrait`) usa fundo neutro de propósito (proteção de tela RD-006: nunca fundo derivado de dado pessoal). Não é falta de cor estável, é decisão registrada no componente.
- **Verificação byte-a-byte**: feita em 12/12/2026 — `getAvatarColor` é puro e determinístico (mesmo nome → mesmo índice de paleta); não há `Math.random` nem cor por posição de lista em nenhum dos consumidores.
- **Planejado**: Cor estável por pessoa
- **Existe hoje**: `src/lib/avatar-colors.ts:11-28` — paleta de 8 pares `bg`/`text` e `hashName` (hash de 32 bits do nome) com `getAvatarColor(name)` escolhendo `hash % PALETTES.length`; `getInitials` (:30-39) devolve iniciais estáveis.
- **Uso real**: 18 componentes consomem `getAvatarColor`/`getInitials` (ex.: `ContactCompareDialog.tsx:12,103`, `ContactMapView.tsx:9,205`, `ContactNotes.tsx:16,328`, `ContactPortrait.tsx:2`).
- **Verificação byte-a-byte**: feita em 12/12/2026 — a mesma pessoa recebe sempre a mesma cor, em qualquer tela; nada pendente.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Cor estável
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
<!-- origem 3844 --> - **Falta**: Cor estável por pessoa
<!-- origem 3844 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3970 --> - **Em andamento**: PR #3853 + PR #3899 (trata deste item; conferir o estado antes de refazer)
<!-- origem 4080 --> - **Estado**: ENTREGUE (12/12/2026)
<!-- origem 4080 --> - **Planejado**: Cor estável por pessoa
<!-- origem 4080 --> - **Existe hoje**: `src/lib/avatar-colors.ts:11-28` — paleta de 8 pares `bg`/`text` e `hashName` (hash de 32 bits do nome) com `getAvatarColor(name)` escolhendo `hash % PALETTES.length`; `getInitials` (:30-39) devolve iniciais estáveis.
<!-- origem 4080 --> - **Uso real**: 18 componentes consomem `getAvatarColor`/`getInitials` (ex.: `ContactCompareDialog.tsx:12,103`, `ContactMapView.tsx:9,205`, `ContactNotes.tsx:16,328`, `ContactPortrait.tsx:2`).
<!-- origem 4080 --> - **Verificação byte-a-byte**: feita em 12/12/2026 — a mesma pessoa recebe sempre a mesma cor, em qualquer tela; nada pendente.
<!-- origem 4080 --> ## Histórico
<!-- origem 4080 --> - **12/12/2026** — Fechado ENTREGUE com verificação byte-a-byte no código de `origin/main`.
<!-- origem 3899 --> - **Estado**: ENTREGUE (12/12/2026)
<!-- origem 3899 --> - **Planejado**: Cor estável por pessoa
<!-- origem 3899 --> - **Existe hoje**: `src/lib/avatar-colors.ts:11-28` — paleta de 8 pares `bg`/`text` e `hashName` (hash de 32 bits do nome) com `getAvatarColor(name)` escolhendo `hash % PALETTES.length`; `getInitials` (:30-39) devolve iniciais estáveis.
<!-- origem 3899 --> - **Uso real**: 18 componentes consomem `getAvatarColor`/`getInitials` (ex.: `ContactCompareDialog.tsx:12,103`, `ContactMapView.tsx:9,205`, `ContactNotes.tsx:16,328`, `ContactPortrait.tsx:2`).
<!-- origem 3899 --> - **Verificação byte-a-byte**: feita em 12/12/2026 — a mesma pessoa recebe sempre a mesma cor, em qualquer tela; nada pendente.
<!-- origem 3899 --> - Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
<!-- origem 3899 --> ## Histórico
<!-- origem 3899 --> - **12/12/2026** — Fechado ENTREGUE com verificação byte-a-byte no código de `origin/main`.
