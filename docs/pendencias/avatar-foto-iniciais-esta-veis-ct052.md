# CT-052 — Avatar foto/iniciais estáveis

- **Estado**: ENTREGUE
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