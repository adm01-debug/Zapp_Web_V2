# X098 — Nota da versão, atalhos, histórico

- **Estado**: ✅ ENTREGUE
- **Prioridade**: P3
- **Anexo**: 01 · **Seção**: 3.9 Talk X — Fase 8 · Templates (X083–X098: 0 concluídos)

## Descrição e origem

Nota da versão, atalhos, histórico.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.9 Talk X — Fase 8 · Templates (X083–X098: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: ⌘S, proteção de alterações
- **Existe hoje** (evidência da auditoria): Histórico existe (fetchVersionHistory)
- **Falta**: Nota/atalhos
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

X084

## Entregue em 07/12/2026

**O que faltava de verdade**: o banco já gravava a nota e o histórico já a devolvia —
`updateTemplate` aceita `note` e chama a RPC de snapshot com `p_note`
(`src/hooks/integrations/useTalkXTemplates.ts:46,207,221`), e a leitura do histórico
seleciona `note` (`:339`). Só que o editor nunca pedia a nota nem a mostrava: toda
versão saía sem explicação de por que foi publicada. ⌘S já existia, mas só dentro do
editor de mensagem (`TalkXTemplateEditor.tsx:750`), e fechar a aba com edição pendente
perdia tudo em silêncio (o `beforeunload` só confirmava a TROCA de template).

**O que foi feito** (`src/components/talkx/TalkXTemplateEditor.tsx`):

| Peça | Linha | Comportamento |
|---|---|---|
| campo "Nota desta versão" | antes do "Salvar template" | `Input` opcional; vai como `note` no `updateTemplate` |
| nota no histórico | painel de versões | cada versão mostra a nota que a explica |
| `beforeunload` | efeito em `isDirty` | recarregar/fechar a aba com edição pendente pede confirmação |

Campo vazio ⇒ `note: null` (caminho antigo preservado, nada de string vazia no banco).

**Prova**: `src/components/talkx/__tests__/TalkXTemplateEditor.x098.test.tsx` — 5 casos
verdes: a nota digitada é a que o save manda; sem nota o payload mantém `note: null`;
o histórico mostra a nota da versão; com edição pendente o `beforeunload` é cancelado;
sem edição pendente não é. `npx tsc --noEmit` 0 erros; suíte do editor 8 arquivos / 40
testes verdes.

**O que segue fora deste item**: X103 (contagem diária do segmento) e X112 (lista lateral
"Meus segmentos") — dependências de outros itens, não de X098.

## Critério de aceite

- ⌘S, proteção de alterações
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).