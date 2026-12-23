# CT-018 — Filtros salvos (renomear/atualizar/padrão)

- **Estado**: PARCIAL
- **Em andamento**: PR #3859 (trata deste item; conferir o estado antes de refazer)
- **Prioridade**: P3
- **Anexo**: 04 · **Seção**: 3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)

## Descrição e origem

Filtros salvos (renomear/atualizar/padrão).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Gestão completa de presets
- **Existe hoje** (evidência da auditoria): FilterPresets.tsx:46-54 só localStorage, salvar/aplicar/excluir
- **Falta**: persistência no servidor (renomear, atualizar e padrão entregues em 12/12/2026; servidor exige tabela nova = migration em produção, regra 8 — decisão do dono)
- **Verificação byte-a-byte**: feita em 12/12/2026 — os três fluxos estão em FilterPresets.tsx: menu `Ações do filtro` com Renomear (handleRename, mantém os filtros e recusa nome vazio), Atualizar com filtros atuais (handleUpdate, desabilitado sem filtro ativo) e Definir/Remover padrão (handleToggleDefault, um único padrão); o padrão é aplicado sozinho ao abrir a lista (useEffect com useRef, sem loop). Campo `isDefault` validado em isValidPreset. Testes: FilterPresets.test.tsx 10 verdes (6 novos) e 490 verdes em src/components/contacts; tsc limpo; lint novas=0.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Preset some ao trocar de máquina

## Dependências

Nenhuma registrada.

## Critério de aceite

- Gestão completa de presets
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Histórico

- 12/12/2026 — renomear/atualizar/padrão implementados em `src/components/contacts/FilterPresets.tsx`
  com menu de ações por preset; persistência continua em `localStorage` (`contact-filter-presets`).
  Servidor segue pendente por exigir tabela nova (regra 8).
