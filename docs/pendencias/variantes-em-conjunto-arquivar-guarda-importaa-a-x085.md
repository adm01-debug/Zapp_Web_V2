# X085 — Variantes em conjunto, arquivar, guarda, importação

- **Estado**: ENTREGUE (lote transacional ligado em 06/12/2026)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.9 Talk X — Fase 8 · Templates (X083–X098: 0 concluídos)

## Descrição e origem

Variantes em conjunto, arquivar, guarda, importação.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.9 Talk X — Fase 8 · Templates (X083–X098: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Lote transacional
- **Existe hoje** (evidência da auditoria): Variantes legadas
- **Falta**: RPCs
- **Conferido em 06/12/2026**: a RPC `save_talkx_template_variants` existe no banco desde
  `20261010151242_save_talkx_template_variants.sql`, com teste de contrato próprio
  (`scripts/db-audit/talkx-save-template-variants.test.sh`, 21 casos) e **responde em producao**.
  O que faltava era o outro lado: o editor nunca chamava a RPC.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Template em uso pode ser apagado

## Dependências

X084

## Critério de aceite

- Lote transacional
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

---

## Implementacao — 06/12/2026 (lote transacional ligado na UI)

### Defeito real encontrado

`TalkXTemplateEditor.addVariant` gravava o conjunto com **N updates seguidos + 1 insert**,
sem transacao. Se uma das chamadas falhasse no meio, o banco ficava com o conjunto invalido —
por exemplo A=40, B=40, nenhum somando 100% — e a tela so mostrava o aviso "⚠ deve ser 100%"
depois, sem caminho de correcao. A RPC que resolve isso existia desde 12/10/2026 e nao era chamada
por nenhum lugar do `src/` (so aparecia em `types.ts`).

### O que passou a acontecer

| Camada | Arquivo | Efeito |
|---|---|---|
| Banco | `20261010151242_save_talkx_template_variants.sql` | valida contagem (0/2/3), pesos somando 100, rotulas unicas, id pertencente ao template, guarda de concorrencia e recusa remover variante com destinatario — tudo numa transacao |
| Hook | `src/hooks/integrations/useTalkXTemplates.ts` (`saveVariantsBatch`) | chama a RPC e traduz o codigo de erro do banco em frase para o agente |
| UI | `src/components/talkx/TalkXTemplateEditor.tsx` (`salvarConjunto`) | adicionar, remover e editar variante gravam o **conjunto inteiro numa chamada**; falha nao deixa meio-salvo |

Regras que a UI agora respeita, porque o banco as impoe:

- Adicionar a 3ª variante: uma chamada com A/B/C e pesos somando 100.
- Remover de 3 para 2: uma chamada com os dois sobreviventes rebalanceados.
- Remover de 2 para 1: nao e A/B (conjunto de 1 nao existe no contrato), entao a sobrevivente
  fica em 100% e o painel segue mostrando uma variante.
- Variante que ja recebeu envio nao e apagada: a RPC recusa e a tela diz o motivo em portugues.

### Prova

- `src/components/talkx/__tests__/TalkXTemplateEditor.variantsBatch.test.tsx` — **4/4 verdes**:
  (1) 3ª variante sai numa unica chamada com os ids preservados e soma 100;
  (2) 3→2 tambem em uma chamada, rebalanceado; (3) 2→1 nao usa o lote e deixa 100%;
  (4) erro do banco aparece traduzido ("ja recebeu envios"), nunca o codigo cru.
- `TalkXTemplateEditor.race.test.tsx` atualizado: a corrida A→B durante a gravacao agora se prova
  no lote (nenhuma gravacao extra depois da troca) — **12/12 verdes**.
- Suite Talk X + hooks: **282 arquivos, 2.489 testes verdes** (4 `expected fail` herdados).
- `npx tsc --noEmit`: 0 erros. `eslint` nos 4 arquivos tocados: limpo.
- Producao: `POST /rest/v1/rpc/save_talkx_template_variants` responde **200** (`not_authenticated`
  sem sessao, como esperado) — a funcao existe no banco `tnnnlkbymytvtqngbbqh`.

### O que ainda falta neste item (registrado, nao entregue)

1. **Guarda de concorrencia exposta na UI**: a RPC aceita `p_expected_updated_at`, mas o editor
   envia `null`. A RPC atualiza `talkx_templates.updated_at` a cada gravacao, entao ligar a guarda
   exige o editor reler o `updated_at` depois de cada lote; feito pela metade, recusaria operacoes
   legitimas em sequencia. Fica como proximo passo.
2. **Importacao de variantes em massa** (a 4ª parte do titulo do item): nao existe nem RPC nem UI.
3. **Arquivar variante** individual: o arquivamento existente (`archiveTemplate`, N-127) e do
   template, nao da variante.
