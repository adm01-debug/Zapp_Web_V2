# CT-052 — Avatar foto/iniciais estáveis

- **Estado**: ENTREGUE (12/12/2026)
- **Prioridade**: P3
- **Anexo**: 04 · **Seção**: 3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)

## Descrição e origem

Avatar foto/iniciais estáveis.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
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

## Histórico

- **12/12/2026** — Fechado ENTREGUE com verificação byte-a-byte no código de `origin/main`.

<!-- recuperado de r4080 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
- **Estado**: ENTREGUE (12/12/2026)
- **Planejado**: Cor estável por pessoa
- **Existe hoje**: `src/lib/avatar-colors.ts:11-28` — paleta de 8 pares `bg`/`text` e `hashName` (hash de 32 bits do nome) com `getAvatarColor(name)` escolhendo `hash % PALETTES.length`; `getInitials` (:30-39) devolve iniciais estáveis.
- **Uso real**: 18 componentes consomem `getAvatarColor`/`getInitials` (ex.: `ContactCompareDialog.tsx:12,103`, `ContactMapView.tsx:9,205`, `ContactNotes.tsx:16,328`, `ContactPortrait.tsx:2`).
- **Verificação byte-a-byte**: feita em 12/12/2026 — a mesma pessoa recebe sempre a mesma cor, em qualquer tela; nada pendente.
## Histórico
- **12/12/2026** — Fechado ENTREGUE com verificação byte-a-byte no código de `origin/main`.
