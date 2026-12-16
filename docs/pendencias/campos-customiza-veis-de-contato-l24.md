# L-24 — Campos customizáveis de contato

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3519
  - Nova seção "Campos personalizados" no painel do contato (`ContactCustomFieldsSection.tsx`, recolhida por padrão; só lê o banco ao abrir): lista, adiciona, edita (nome travado, porque grava por upsert em contact_id+field_name) e remove com confirmação; estados carregando/vazio/erro de leitura com "Tentar de novo"; toast de erro, inclusive o delete bloqueado pela RLS (0 linhas).
  - Formulário bloqueia nome vazio ou com `{`, `}`, `|` e avisa quando o nome é variável built-in do Talk X (o envio ignora). Hook `useContactCustomFields` ganhou `isError` (aditivo). Sem DDL: tabela, índice e RLS já existiam.
  - Fora: só tipo `text` (o `field_type` não tem outros usos hoje); sem campos na tela de cadastro/edição do contato. Comportamento em produção NÃO VERIFICADO (depende do deploy).
- **Prioridade**: P2
- **Anexo**: 08 · **Seção**: 3.6 Contatos, CRM e Catálogo

## Descrição e origem

Campos customizáveis de contato.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.6 Contatos, CRM e Catálogo).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: README "Gestão de contatos com campos customizáveis"
- **Existe hoje** (evidência da auditoria): Serviço/hook de upsert/delete (src/hooks/crm/useContactCustomFields.ts:40,56) sem nenhuma tela de edição; único consumidor é a pré-visualização do Talk X (TalkXCampaignWizard.tsx:584)
- **Falta**: UI no cadastro/detalhe do contato
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Equipe não consegue registrar dados próprios do cliente

## Dependências

Nenhuma registrada.

## Critério de aceite

- README "Gestão de contatos com campos customizáveis"
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo byte-a-byte contra a `main`: a PR citada (#3519) foi fechada sem merge, mas 100% das linhas de código do diff dela já estão presentes na `main` (comparação de blob por arquivo). O conteúdo foi incorporado por outra via; nada do trabalho se perdeu. Card fecha como ENTREGUE.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3519
