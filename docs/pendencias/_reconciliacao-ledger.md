# Reconciliação do ledger com o código de hoje

> Gerado por `node scripts/qa/reconciliar-ledger.mjs --write`. Não editar à mão.

O ledger vem da auditoria de 12/10/2026. Muitos cards abrem com "Falta: ligar" para
componentes que outra sessão já ligou; outros citam arquivo que só existe no teste.
Este relatório responde só uma pergunta mecânica: **os arquivos que o card cita têm
consumidor fora de teste hoje?** Ele não decide se o card está entregue.

- Cards no ledger: **999**
- Cards abertos (PARCIAL / NÃO IMPLEMENTADO / BLOQUEADO / sem estado): **899**
- Abertos com todo arquivo citado já consumido (`LIGADO`): **299**
- Abertos com arquivo citado sem consumidor (`ORFAO`): **8**
- Abertos sem arquivo citado (`SEM_REFERENCIA`): **592**

## Órfãos reais (arquivo citado sem consumidor fora de teste)

| Card | Estado | Arquivo sem consumidor | Consumidores |
| --- | --- | --- | --- |
| [faxina-de-a-rfa-os-f92](./faxina-de-a-rfa-os-f92.md) | NAO_IMPLEMENTADO | `src/i18n/team-chat.ts` | 0 |
| [faxina-de-a-rfa-os-tc86](./faxina-de-a-rfa-os-tc86.md) | NAO_IMPLEMENTADO | `src/i18n/team-chat.ts` | 0 |
| [modelo-v2-no-front-x104](./modelo-v2-no-front-x104.md) | PARCIAL | `src/segments/segmentRules.ts` | 0 |
| [presena-a-real-f73](./presena-a-real-f73.md) | NAO_IMPLEMENTADO | `src/hooks/team-chat/useTeamPresence.ts` | 0 |
| [presena-a-real-tc66](./presena-a-real-tc66.md) | NAO_IMPLEMENTADO | `src/hooks/team-chat/useTeamPresence.ts` | 0 |
| [preset-a-rfa-o-pipeline-vazio-criar-deal-e-place-e12](./preset-a-rfa-o-pipeline-vazio-criar-deal-e-place-e12.md) | NAO_IMPLEMENTADO | `src/components/CommandPalette.tsx` | 0 |
| [presets-de-filtros-e-deep-link-contact-message-n-sl206](./presets-de-filtros-e-deep-link-contact-message-n-sl206.md) | NAO_IMPLEMENTADO | `src/hooks/chat/index.ts` | 0 |
| [web-vitals-reais-e47](./web-vitals-reais-e47.md) | PARCIAL | `src/main.tsx` | 0 |

Ponto de entrada (`src/main.tsx`) e arquivo carregado por caminho dinâmico aparecem
como órfão sem serem: confira o card antes de tratar a linha como lacuna.

## Como usar esta lista

O restante está no resultado cru, para não inchar este arquivo:

```bash
node scripts/qa/reconciliar-ledger.mjs --json > /tmp/ledger.json
```

- `LIGADO` (299 cards): todo arquivo citado já é importado por código de produção.
  Antes de refazer o item, leia o card: provavelmente a lacuna declarada já foi entregue.
- `SEM_REFERENCIA` (592 cards): não citam arquivo; exigem leitura humana.

