# IA-009 — Kill switch (desligar IA no servidor)

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3494
  Nova aba admin "Desligar IA" (`src/components/admin/AiKillSwitchTab.tsx` + `src/hooks/admin/useAiKillSwitch.ts`): lista as chaves `ai.capability.*` e `ai.provider.*` existentes e uma linha `ai.bot.<conexão>` por conexão, com estado, autor e horário da última alteração; ligar/desligar pede confirmação, grava por upsert (`key`, `enabled`, `updated_by`), registra `settings_changed` na auditoria e invalida o cache do `useFeatureFlag`.
  Semântica igual à do servidor: conexão sem linha = ativa; `chatbot_l1` só aparece se a linha existir (a ausência vale desligado no servidor e a tela não cria essa chave). Aba visível só para admin (RLS só deixa admin gravar).
  Fora: não há botão de apagar chave (apagar volta para "ligado por ausência"); efeito em produção não verificado com clique real.
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Kill switch (desligar IA no servidor).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Flags por capacidade, bot e provedor, com desligamento imediato
- **Existe hoje** (evidência da auditoria): _shared/ai-feature-flags.ts:34-68 (10 capacidades, lido em ai-guards.ts:17/ai-auth.ts:102); sem chave ai.provider./ai.bot. (ai-feature-flags.ts:19-20); sem tela (nenhum ai.capability em src/); caminho HMAC do chatbot-l1 não passa pelo gate (chatbot-l1/index.ts:27-34); classify-, elevenlabs-, ai-proxy, talkx-ai, sentiment-alert fora do mapa
- **Falta**: Chaves por provedor/bot, tela admin, cobrir webhook do bot e efeitos automáticos
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

integrações, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Em incidente/custo alto não dá para desligar só um provedor ou o bot sem SQL; o bot automático não para

## Dependências

Nenhuma registrada.

## Critério de aceite

- Flags por capacidade, bot e provedor, com desligamento imediato
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3494) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3494
