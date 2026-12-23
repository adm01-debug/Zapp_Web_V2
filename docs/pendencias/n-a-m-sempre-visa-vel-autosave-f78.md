# F78 — N × M sempre visível + autosave

- **Estado**: IMPLEMENTADO (conferido em 15/12/2026)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.19 Multiplix — plano de finalização (F01–F100)

## Descrição e origem

N × M sempre visível + autosave.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.19 Multiplix — plano de finalização (F01–F100)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Contagem + autosave no servidor
- **Existe hoje** (evidência da auditoria): Contagem (MultiplixComposerDialog.tsx:123); sem autosave
- **Falta**: — (autosave entregue em 15/12/2026; ver "Conferência de 15/12/2026")
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Conferência de 15/12/2026

- **Contagem N×M**: `src/components/multiplix/MultiplixView.tsx` — `messageCount = contactCount * blockCount` alimenta o card e o texto do confirm ("Isso envia N mensagens"). Já estava pronta; não foi tocada.
- **Autosave (o que faltava)**: `MultiplixView.tsx` grava o rascunho salvo sozinho 1,2 s depois da última alteração, pelo MESMO caminho do botão (`persistDraft`: `updateMultiplixDraft` + `upsertMultiplixTextBlock` no bloco de texto, que é a fonte do envio).
  - Cadência: 1,2 s de pausa; ao esconder a aba (`visibilitychange` → `hidden`) grava na hora, sem esperar — é o momento em que o rascunho se perdia.
  - Guardas: não grava texto vazio (apagaria o rascunho bom e derrubaria prévia/revisão), não grava acima do teto da conexão, não escreve durante um envio (`enviandoRef`) e não regrava a mesma assinatura (nome + texto + conexão).
  - Rodapé com estado ao vivo (`aria-live`): "Salvando…" → "Rascunho salvo às HH:MM" → em falha "Não foi possível salvar automaticamente · use 'Atualizar rascunho'" (sem toast a cada tecla; o caminho manual continua).
  - Renomear o disparo grava mas NÃO força recálculo de prévia/revisão — nome não muda o que a pessoa recebe.
- **Prova**: `src/components/multiplix/__tests__/MultiplixView.f78-autosave.test.tsx` (novo, 5 casos: grava após a pausa; nome grava sem recalcular; texto vazio não grava; falha avisa e mantém o rascunho; aba escondida grava na hora). Suíte da tela: `npx vitest run src/components/multiplix` → **25 arquivos / 130 testes, exit 0**; `npx tsc -b --force` → exit 0.
- **Sem DDL**: as RPCs de rascunho e de bloco já existem em produção.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Perda de rascunho

## Dependências

Nenhuma registrada.

## Critério de aceite

- Contagem + autosave no servidor
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Reverificação 12/12/2026

- Implementação aberta: PR #3850 (`feat(multiplix): rascunho salvo passa a se autosalvar (F78)`).
- Continua **PARCIAL** até a #3850 entrar. Não reimplementar.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3970 --> - **Em andamento**: PR #3850 (trata deste item; conferir o estado antes de refazer)
