# TC-78 — "Digitando…"

- **Estado**: ENTREGUE (06/12/2026) — PR #3713
  - `useTeamTyping` (transmissão por broadcast, throttle de 2 s, parada em 3 s, esconder em 4 s) existia e era testado desde F88, mas **nenhuma tela o usava**: ninguém no grupo jamais via "fulano está digitando...".
  - Agora `useTeamChatPanel` abre o canal por conversa e chama `sendTyping` só quando o campo cruza vazio ↔ com texto (o throttle cuida das teclas seguintes; apagar tudo ou enviar avisa que parou). `typingLabel` vai para a tela.
  - `TeamChatPanel` mostra o aviso acima do campo numa região viva (`role="status"`, `aria-live="polite"`), vazia quando ninguém digita (não ocupa espaço).
  - Verificado: `useTeamChatPanel.digitando-f85.test.tsx` 3/3 (não anuncia na montagem, anuncia na primeira letra, para ao esvaziar, ignora só espaços, repassa o rótulo) e `TeamChatPanel.digitando-f85.test.tsx` 2/2 (região viva com o nome; vazia sem ninguém); suíte `src/components/team-chat src/hooks/team-chat` **68 arquivos / 560 testes verdes**; `npx tsc --noEmit` limpo.
- **Prioridade**: P3
- **Anexo**: 03 · **Seção**: 3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação

## Descrição e origem

"Digitando…".

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Indicador em lista/cabeçalho
- **Existe hoje** (evidência da auditoria): useTeamTyping.ts:13 + teste, sem consumidor
- **Falta**: Ligar em TeamChatInputArea
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Indicador em lista/cabeçalho
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).