# A11Y-CRM-01 — Nome acessível nos botões só de ícone

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P1
- **Anexo**: 04 · **Seção**: 3.11 Auditorias Y14 (a11y), Y24 (RLS) e W4 (performance) — sem correção versionada

## Descrição e origem

Nome acessível nos botões só de ícone.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.11 Auditorias Y14 (a11y), Y24 (RLS) e W4 (performance) — sem correção versionada).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`PARCIAL`) vinha da auditoria de
12/10/2026 e **não foi reverificado desde então**. A entrega foi feita depois, por outra
sessão, e o documento ficou para trás.

- **Lacuna que o documento declarava**: 2 aria-labels (fechar da ficha e adicionar nota)
- **Prova de hoje**: Os 2 botões apontados têm nome acessível hoje: src/components/contacts/ContactDetailPanel.tsx:548-552 (<button onClick={onClose} aria-label="Fechar detalhes do contato">) e src/components/contacts/ContactNotes.tsx:246-249 (Button size="icon" com aria-label={showInput ? 'Fechar nova nota' : 'Nova nota'}). Os caminhos da auditoria (src/components/crm/) não existem mais; os arquivos vivem em src/components/contacts/. Demais botões de ícone da ficha e das notas também têm aria-label (ContactDetailPanel.tsx:522,536,714; ContactNotes.tsx:272,349,400,413,427).

Conferido por reverificação com refutação adversarial: a afirmação "já está pronto" foi
submetida a duas lentes independentes (ligação ponta a ponta e cobertura do escopo) e
**nenhuma conseguiu derrubá-la**. Um item cujo componente existisse sem estar ligado, ou
cuja entrega cobrisse só parte do critério de aceite, teria voltado para "ainda falta".

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: aria-label
- **Existe hoje** (evidência da auditoria): Cards/lista/tabela corrigidos (ContactCard.tsx:70, ContactListItem.tsx:155, ContactsTable.tsx:225); fechar do painel (ContactDetailPanel.tsx:222-228) e adicionar nota (ContactNotes.tsx:154-160) sem nome
- **Falta**: 2 aria-labels
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Leitor de tela não fecha a ficha

## Dependências

Nenhuma registrada.

## Critério de aceite

- aria-label
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- **Prova de hoje**: Os 2 botões apontados têm nome acessível hoje: src/components/contacts/ContactDetailPanel.tsx:548-552 (<button onClick={onClose} aria-label="Fechar detalhes do contato">) e src/components/contacts/ContactNotes.tsx:246-249 (Button size="icon" com aria-label={showInput é 'Fechar nova nota' : 'Nova nota'}). Os caminhos da auditoria (src/components/crm/) não existem mais; os arquivos vivem em src/components/contacts/. Demais botões de ícone da ficha e das notas também têm aria-label (ContactDetailPanel.tsx:522,536,714; ContactNotes.tsx:272,349,400,413,427).  <!-- r4062 -->
