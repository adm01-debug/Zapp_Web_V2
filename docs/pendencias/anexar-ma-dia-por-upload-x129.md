# X129 — Anexar mídia por upload

- **Estado**: ENTREGUE — ✅ IMPLEMENTADO (29/11/2026)
- **Prioridade**: P1
- **Anexo**: 01 · **Seção**: 3.11 Talk X — Fase 10 · Criar, revisar e agendar (X118–X139: 0 concluídos)

## Descrição e origem

Anexar mídia por upload.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.11 Talk X — Fase 10 · Criar, revisar e agendar (X118–X139: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: "Selecionar arquivo"
- **Existe hoje** (evidência da auditoria): Só "URL pública" (TalkXCampaignWizard.tsx:500)
- **Falta**: Upload
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Operador precisa hospedar arquivo fora

## Dependências

X061

## Critério de aceite

- "Selecionar arquivo"
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Implementado (29/11/2026)

**Causa real.** O passo de mensagem do wizard só tinha o campo de URL pública
(`TalkXCampaignWizard.tsx`, antiga linha 695): o operador precisava hospedar o
arquivo fora do sistema para anexar mídia numa campanha.

**UI** — `src/components/talkx/TalkXCampaignWizard.tsx`:

- O campo de URL foi substituído pelo `TalkXMediaDropzone` — o MESMO componente
  que o editor de template já usa (X095). Sem duplicar regra: ele valida contra o
  bucket `talkx-media` (X061: 16 MB + 10 tipos MIME), sobe o arquivo, lê as
  dimensões e oferece "Usar link" para os templates antigos que guardam `https://`.
- O componente é controlado: `mediaValue` vem do estado do formulário
  (`hasMedia`/`mediaUrl`/`mediaType`) e `handleMediaChange` devolve para o
  `setMediaUrl`/`setMediaType` que o `handleSave` já persistia — nada mudou no
  contrato de gravação nem no payload da campanha.
- O caminho gerado (`talkx-media/<profile_id>/<uuid>-<arquivo>`) é exatamente o
  que o envio assina em X062 (`parseTalkxMediaReference`), então a mídia anexada
  na tela agora chega ao destinatário.

**Validação real**

- `npx tsc --noEmit -p tsconfig.app.json` → limpo.
- `node scripts/ci/lint-ratchet.mjs` → `novas=0`.
- `npx vitest run src/components/talkx` → **1563/1563** (3 novos em
  `TalkXCampaignWizard.uploadMidia.test.tsx`).
- **Prova de regressão**: revertendo só a montagem do dropzone no wizard, os 3
  testes novos ficam vermelhos (3 failed); com o conserto, verde.

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO (29/11/2026)
