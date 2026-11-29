Task t_1f5f3f00: fix(ui): robustez dos primitivos (descrição do diálogo, skip link, temporizadores, table scope, sparkline, avatar)
  status:    running
  assignee:  iris
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_1f5f3f00
  max-retries: 2 (default)
  created:   2026-10-12 08:33 by claude
  started:   2026-10-12 16:25

Body:
ESPECIALISTA DA ÁREA: iris (telas e componentes). Abra a skill de área do seu perfil antes de editar. A PRIMEIRA LINHA do `.tmp/relato.md` deve ser EXATAMENTE `Especialista: iris` (o revisor confere), e o relato lista os arquivos tocados e os testes.
Origem: auditoria de paridade V3 → V2, Parte 7 (`docs/audits/AUDITORIA_PARIDADE_V3_UI_PARTE7_COMPONENTS_UI_2026-10-12.md`; enquanto não estiver integrada, leia `~/hermes-workspaces/.assets/paridade-ui/AUDITORIA_PARIDADE_V3_UI_PARTE7_COMPONENTS_UI_2026-10-12.md`). O código de referência da V3 está em `~/projetos/Zapp_Web_V3/src` (somente leitura: NÃO copie arquivos inteiros, porque V3 e V2 usam tokens e estruturas diferentes; porte o COMPORTAMENTO). Antes de mexer, confirme no código ATUAL (dia/2026-10-11) que a lacuna ainda existe; se já estiver resolvida, prove no relato e feche sem commit de código. Sem migration, Edge Function ou dependência nova; nenhuma informação sai do sistema (sem exportar/baixar/imprimir). Só tokens do sistema (nenhuma cor literal); movimento só em transform/opacity com `useReducedMotion`.

PROBLEMA
Seis diferenças de robustez entre V3 e V2, todas nos primitivos de `src/components/ui/`: (a) `DialogContent` da V3 injeta uma descrição oculta (`DialogPrimitive.Description` com `useId`, texto "Conteudo da caixa de dialogo") quando falta `aria-describedby`; a V2 não, e o Radix avisa no console e o leitor de tela perde contexto. (b) `SkipLink` da V3 põe `tabindex=-1` no destino se ele não tiver, antes de focar; a V2 pode não focar alvos não focáveis. (c) na V2 há `setTimeout` sem limpeza ao desmontar em `offline-indicator.tsx` (some do aviso "voltou" em 3 s), `visually-hidden.tsx` (anúncio em 100 ms) e `skip-link.tsx` (indicador em 3 s); a V3 guarda o id e limpa. (d) `TableHead` da V3 tem `scope="col"` por padrão. (e) `Sparkline` da V3 marca o SVG com `aria-hidden` (decorativo). (f) `AvatarGroup` da V3 usa chave estável (`src-alt-fallback-index`) em vez do índice. Referência V3: os mesmos arquivos em `~/projetos/Zapp_Web_V3/src/components/ui/`.

O QUE FAZER
1. Aplique as seis correções mantendo a API pública e o visual atuais (a V2 tem melhorias próprias em `skip-link`: preserve o que ela já faz, como `availableTargets`).
2. (a) cuide para o texto da descrição fallback ser em português e para não duplicar quando o chamador já passa `aria-describedby` ou `aria-describedby={undefined}` de propósito (vários diálogos da V2 passam `aria-describedby={undefined}`: nesse caso NÃO injete).
3. Testes: diálogo sem descrição ganha a oculta; diálogo com `aria-describedby={undefined}` não ganha; skip link foca um alvo sem tabindex; desmontar antes do tempo não dispara `setState`; `TableHead` tem `scope=col`; sparkline é `aria-hidden`; chaves do avatar são estáveis.

ARQUIVOS QUE PODE TOCAR
- src/components/ui/dialog.tsx, skip-link.tsx, offline-indicator.tsx, visually-hidden.tsx, table.tsx, sparkline.tsx, avatar.tsx
- src/components/ui/__tests__/ (testes novos ou existentes dos arquivos acima)

CRITÉRIO DE PRONTO
1. As seis correções feitas sem mudar a API.
2. Teste por correção.
3. Testes unitários PRÓPRIOS deste cartão (vermelho antes, verde depois quando houver comportamento novo), listados no relato com o nome de cada caso.
4. zapp-verify . --rapido verde.


Events (21):
  [2026-10-12 16:24] reprioritized {'priority': 9}
  [2026-10-12 16:25] [run 11179] claimed {'lock': 'Joaquim:13636', 'expires': 1791834045, 'run_id': 11179}
  [2026-10-12 16:25] [run 11179] spawned {'pid': 26888, 'started_at': '|179183314561'}
  [2026-10-12 16:25] [run 11179] heartbeat
  [2026-10-12 16:26] [run 11179] heartbeat
  [2026-10-12 16:27] [run 11179] heartbeat
  [2026-10-12 16:28] [run 11179] heartbeat
  [2026-10-12 16:29] [run 11179] heartbeat
  [2026-10-12 16:30] [run 11179] heartbeat
  [2026-10-12 16:31] [run 11179] heartbeat
  [2026-10-12 16:32] [run 11179] heartbeat
  [2026-10-12 16:33] [run 11179] heartbeat
  [2026-10-12 16:34] [run 11179] heartbeat
  [2026-10-12 16:35] [run 11179] heartbeat
  [2026-10-12 16:36] [run 11179] heartbeat
  [2026-10-12 16:37] [run 11179] heartbeat
  [2026-10-12 16:38] [run 11179] heartbeat
  [2026-10-12 16:40] [run 11179] heartbeat
  [2026-10-12 16:41] [run 11179] heartbeat
  [2026-10-12 16:42] [run 11179] heartbeat

Runs (1):
  #11179 running      @iris  active  2026-10-12 16:25
