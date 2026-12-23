# F92 — Faxina de órfãos

- **Estado**: BLOQUEADO
- **Prioridade**: P3
- **Anexo**: 03 · **Seção**: 3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação

## Descrição e origem

Faxina de órfãos.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Apagar arquivos sem uso
- **Existe hoje** (evidência da auditoria): src/i18n/team-chat.ts, TeamChatA11y.tsx, team-chat-tokens.css, scripts/team-chat-db-validate.mjs existem
- **Falta**: Apagar ou ligar
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Conferencia de 13/12/2026

- **Ligados ? n?o s?o ?rf?os**: `src/components/team-chat/TeamChatA11y.tsx` ? montado em `TeamChatPanel.tsx:20` (`TeamChatAnnouncer` + `TeamChatSkipLink`, item E86); `scripts/team-chat/team-chat-db-validate.mjs` roda no CI por `.github/workflows/ci.yml:185` junto do `.unit.mjs`.
- **?rf?os reais, mantidos sem apagar** (regra de preserva??o de trabalho de outro agente): `src/i18n/team-chat.ts` (cat?logo PT-BR do m?dulo, zero consumidores) e `src/styles/team-chat-tokens.css` (n?o ? importado em `src/index.css`).
- **Bloqueio**: ligar o cat?logo exige trocar texto literal por `t()` em 23 componentes do Team Chat que t?m 23 arquivos de teste buscando o texto literal ? decis?o de escala de i18n do dono, n?o faxina de ?rf?os.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Apagar arquivos sem uso
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).