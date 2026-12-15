# IA-073 — Proteger números/condições

- **Estado**: ENTREGUE — ✅ IMPLEMENTADO e publicado (conferido em 01/12/2026: `ai-enhance-message` v673 em produção importa `_shared/preservar-numeros.ts`)
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Proteger números/condições.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Preço/quantidade/data preservados na reescrita
- **Existe hoje** (evidência da auditoria): Nada
- **Falta**: Verificador de invariantes
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

IA pode alterar preço/prazo numa reescrita

## Dependências

Nenhuma registrada.

## Critério de aceite

- Preço/quantidade/data preservados na reescrita
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## O que foi feito (29/11/2026)

A reescrita de mensagem (`ai-enhance-message`) entregava ao atendente o texto do
modelo **sem nenhuma conferência**: "R$ 45,90" podia voltar como "R$ 54,90" e ia
direto para o WhatsApp do cliente. Agora há um verificador de invariantes.

**`supabase/functions/_shared/preservar-numeros.ts`** (novo)
- `extrairNumeros()` separa **moeda** (`R$ 1.045,90`), **data** (`12/03`, `12 de março`),
  **percentual** (`15%`) e **número solto** (quantidade, prazo `3 dias`, hora `18h`,
  pedido `8842`), sem contar o mesmo algarismo duas vezes.
- `normalizarMoeda()` trata os dois formatos: `1.045,90`, `1045,90` e `1045.90` viram
  o mesmo valor.
- `conferirNumeros()` devolve `perdidos` (valor do original que sumiu ou mudou) e
  `inventados` (número novo). Repetição conta ocorrência: dizer "2 caixas" e omitir o
  segundo "2" reprova.
- `avisoDeNumeros()` gera a frase para o atendente conferir.

**`supabase/functions/ai-enhance-message/index.ts`**
- O prompt ganhou a regra explícita de nunca alterar número.
- Depois da resposta: se houve perda, **uma** nova tentativa passando ao modelo quais
  valores ele mudou. Persistindo, a reescrita é **descartada** e a API devolve o texto
  original com `reverteuPorNumeros: true`, `numerosPerdidos` e `aviso` — nunca entrega
  valor trocado.

### Evidência

| Verificação | Resultado |
| --- | --- |
| `tests/contracts/ia073-numeros-preservados.contract.test.ts` | **11/11 verdes** |
| Suíte de contratos completa | **1481/1490** — as 9 falhas são as mesmas da `main` limpa (ver abaixo) |
| `deno check supabase/functions/ai-enhance-message/index.ts` | limpo |

Falhas herdadas (idênticas com e sem esta mudança, conferido por `git stash`):
`ai-rate-limit-e-orcamento` (3), `ai-resilience-prazos-retry` (2),
`ai-vision-modality` (2), `axe-contatos` (1), `telefonia-contrato-docs` (1).

Casos travados no teste: preço trocado é acusado e o aviso cita o valor; prazo que
sumiu ("5 dias" → "em breve") reprova; data alterada (12/03 → 12/04) reprova; `12/03`
é lido como data, não como "12" e "03"; acrescentar "18h" não reprova mas é reportado.

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO e publicado (conferido em 01/12/2026: `ai-enhance-message` v673 em produção importa `_shared/preservar-numeros.ts`)
