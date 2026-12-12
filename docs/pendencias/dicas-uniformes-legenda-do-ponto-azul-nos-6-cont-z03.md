# Z03 — Dicas uniformes + legenda do ponto azul nos 6 controles

- **Estado**: ENTREGUE
- **Prioridade**: P3
- **Anexo**: 06 · **Seção**: 3.4 Consistência de design (Z01–Z03)

## Descrição e origem

Dicas uniformes + legenda do ponto azul nos 6 controles.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/06-inbox-arquivos-design.md` (3.4 Consistência de design (Z01–Z03)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: "Nome: estado — ação" e legenda
- **Existe hoje** (evidência da auditoria): Só volume: VolumeTriggerButton.tsx:30-35; cadeado/sino só "Ativar/Desativar…" (ScreenProtectionToggle.tsx:39-41, PushNotificationToggle.tsx:21-23); tema "Modo claro" (Sidebar.tsx:258); ponto azul do sino/cadeado (= ligado) sem legenda
- **Falta**: nada — os cinco controles rápidos falam o mesmo idioma.
- **Nota**: cadeado (`ScreenProtectionToggle.tsx`) e sino (`PushNotificationToggle.tsx`) já estavam em "Nome: estado — clique para…", mas o cadeado não explicava o ponto azul: agora mostra "ponto = ligado" na dica, igual ao sino. O tema (`Sidebar.tsx:51`) saiu de "Modo claro/Modo escuro" para "Tema: claro/escuro — clique para…" no `aria-label` e na dica; o volume já trazia estado + legenda (`VolumeTriggerButton.tsx`, D03). Testes: `ScreenProtectionToggle.dica.test.tsx` (novo caso da legenda), `PushNotificationToggle.dica.test.tsx` e `defaultTourSteps.alvos.test.tsx` ajustado ao novo `aria-label`. Verificado em 12/12/2026: 11 testes verdes, `tsc --noEmit` limpo, lint ratchet `novas=0`.

- **Verificação byte-a-byte**: feita em 12/12/2026 — só texto de `aria-label`/dica; nenhum comportamento, permissão ou dado tocado.

## Camadas afetadas

banco, RLS/permissões, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Ponto azul significa coisas diferentes sem explicação

## Dependências

Nenhuma registrada.

## Critério de aceite

- "Nome: estado — ação" e legenda
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).