# ARQ-19 — Encaminhar por item (cartão, lista, tabela, detalhes)

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P1
- **Anexo**: 06 · **Seção**: 3.1 Arquivos — redesign 50 etapas (01/10) e "Próximos passos"

## Descrição e origem

Encaminhar por item (cartão, lista, tabela, detalhes).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/06-inbox-arquivos-design.md` (3.1 Arquivos — redesign 50 etapas (01/10) e "Próximos passos").

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`PARCIAL`) vinha da auditoria de
12/10/2026 e **não foi reverificado desde então**. A entrega foi feita depois, por outra
sessão, e o documento ficou para trás.

- **Lacuna que o documento declarava**: Ligar cada botão a openForward([item]) (todos disabled com title="Disponível em breve")
- **Prova de hoje**: Os quatro pontos estão ligados ao mesmo `openForward` (/home/user/Zapp_Web_V2/src/components/inbox/tabs/FilesTab.tsx:408): cartão — /home/user/Zapp_Web_V2/src/components/inbox/tabs/FileCard.tsx:185-187 (`aria-label="Encaminhar"`, `onClick={onForward}`) alimentado por /home/user/Zapp_Web_V2/src/components/inbox/tabs/FilesContent.tsx:310 (`onForward={() => actions.onForward(item)}`) com `actions.onForward: (item) => openForward([item])` em FilesTab.tsx:582; lista — /home/user/Zapp_Web_V2/src/components/inbox/tabs/FilesListView.tsx:145; tabela — /home/user/Zapp_Web_V2/src/components/inbox/tabs/FilesTableView.tsx:246; detalhes — /home/user/Zapp_Web_V2/src/components/inbox/tabs/FileDetailPanel.tsx:190 via `handleDetailForward` (FilesTab.tsx:430 → `openForward([item])`, usado em :601/:609). Nenhum desses botões tem `disabled`; o único `disabled` restante em FileDetailPanel.tsx:182 é outro botão. Testes travam a ausência do rótulo antigo: FileCard.test.tsx:178, FilesContent.test.tsx:80, FileDetailPanel.test.tsx:264.

Conferido por reverificação com refutação adversarial: a afirmação "já está pronto" foi
submetida a duas lentes independentes (ligação ponta a ponta e cobertura do escopo) e
**nenhuma conseguiu derrubá-la**. Um item cujo componente existisse sem estar ligado, ou
cuja entrega cobrisse só parte do critério de aceite, teria voltado para "ainda falta".

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Após a PR G, botão de cada item ligado ao serviço real
- **Existe hoje** (evidência da auditoria): FileCard.tsx:112-120, FilesListView.tsx:116, FilesTableView.tsx:169, FileDetailPanel.tsx:82 — todos disabled title="Disponível em breve"; onForward chega ao FileCard (FilesContent.tsx:289) e é ignorado; só "Encaminhar N" da barra de seleção funciona (FilesTab.tsx:402)
- **Falta**: Ligar cada botão a openForward([item])
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Atendente vê "em breve" num recurso que já existe; precisa entrar no modo seleção para encaminhar 1 arquivo

## Dependências

nenhuma

## Critério de aceite

- Após a PR G, botão de cada item ligado ao serviço real
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).