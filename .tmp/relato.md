Especialista: iris

## O que mudou e por quê
- `src/components/gmail/GmailLabelSidebar.tsx` (novo): barra lateral com as pastas fixas do Gmail (Inbox, Não lidos, Favoritos, Importantes, Enviados, Rascunhos, Spam, Lixeira) e os marcadores personalizados do hook (`labels`), contagem vinda de `email_labels.message_count` (aparece só quando há), `aria-current="page"` na pasta ativa, teclado ↑/↓/Home/End e, no celular, um seletor nativo com as mesmas pastas.
- `src/components/gmail/GmailInboxView.tsx`: troca as abas inbox/unread/starred/sent pela barra lateral; `labels` do hook passa a ser usado. A pasta ativa vive na URL (`?pasta=<gmail_label_id>`, Inbox quando ausente), restaurada no `popstate`. O recorte por pasta é `UNREAD`/`STARRED`/`IMPORTANT` pela flag da thread e o resto por `gmail_label_id` em `label_ids`. Nenhum aviso de reconexão foi adicionado (PE-08 preservado).
- Testes dos dois arquivos.

## Prova
- verde depois: `npx vitest run src/components/gmail/__tests__/GmailLabelSidebar.test.tsx src/components/gmail/__tests__/GmailInboxView.test.tsx` → `Test Files 2 passed (2); Tests 27 passed (27)`.
- diretório inteiro: `npx vitest run src/components/gmail` → `Test Files 6 passed (6); Tests 92 passed (92)`.
- guardas vizinhas: `npx vitest run src/components/integrations/__tests__/corCruaTokens.test.tsx src/components/settings/__tests__/SettingsView.test.tsx` → `Test Files 2 passed (2); Tests 18 passed (18)`.
- tipos: `npx tsc --noEmit` → `ERRORS=0`; lint dos 4 arquivos: `0 errors, 0 warnings` (ratchet de pré-commit: `baseline=0, atual=0, novas=0`).
- Os testes novos renderizam o componente REAL e disparam o evento do usuário (clique, teclado, `change` do seletor): pasta Favoritos/Não lidos/Spam/Lixeira filtra a lista, marcador aparece e filtra, pasta vai para a URL com `aria-current`, e o seletor do celular troca a pasta.

## O que NÃO fiz e por quê
- Captura de tela: não produzi imagem. Renderizar a tela exige conta Gmail ativa e subir servidor de desenvolvimento (proibido pela R1 — nada de preview/servidor com produção). A prova é o teste que renderiza a tela real; nenhum token/valor visual novo foi criado (só classes e o `Badge` já existentes).
- Não mexi em token/reconexão (PE-06/07/08), fora do escopo deste cartão.
