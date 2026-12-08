# ES-30 — "Abrir no CRM"

- **Estado**: ENTREGUE
- **Prioridade**: P3
- **Anexo**: 04 · **Seção**: 3.8 E-mail — sidebar de contato/empresa (ES-01–ES-50)

## Descrição e origem

"Abrir no CRM".

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.8 E-mail — sidebar de contato/empresa (ES-01–ES-50)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Ação onde houver permissão
- **Existe hoje** (evidência da auditoria): "Vincular empresa" existe; "Abrir no CRM" ausente
- **Falta**: Link
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

RLS/permissões

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

URL do Singu

## Critério de aceite

- Ação onde houver permissão
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Implementação — 06/12/2026

**Causa da ausência:** o painel de e-mail (`EmailContactPanel`) mostrava o contexto da
empresa (`CompanyContextSection`), mas não oferecia caminho para o CRM 360°. O CRM
externo não expõe busca por id, então o deep link usa o mesmo filtro do campo de busca
da aba Empresas (`nome_fantasia` com `ilike`).

**Fluxo entregue (ponta a ponta):**

1. `EmailContactPanel` — botão **"Abrir no CRM"** em `CompanyContextSection`
   (`data-testid="email-open-in-crm"`), visível somente para `isSupervisor`
   (`useUserRole`), porque o CRM 360° é restrito a administrador/supervisor.
2. `useNavigationHistory` — novo parâmetro de URL `crmCompany` em
   `NAV_PARAM_SANITIZERS` (trim, `CRM_SEARCH_MAX_LENGTH = 120`); valores inválidos
   não apagam o que já estava na URL.
3. `CRM360ExplorerView` — lê `crmCompany` da URL, abre já na aba **Empresas**
   (`companies`) e repassa o termo como `initialSearch`.
4. `DataExplorerTable` — prop `initialSearch` preenche o campo de busca e aplica o
   filtro **uma única vez** na montagem (guarda em `useRef`). Limpar a busca ou trocar
   de página/ordenação não reaplica o recorte.

**Verificado de verdade:**

- `npx vitest run src/components/crm360 src/components/email src/hooks/system` →
  49 arquivos, 406 testes verdes (1 `expected fail` herdado).
- `DataExplorerTable.buscaInicial.test.tsx` (novo): 3 casos — filtro na primeira
  consulta, limpar a busca devolve a lista completa, sem busca inicial a consulta
  continua sem filtro.
- `EmailContactPanel.test.tsx`: 25 testes verdes, incluindo o botão por permissão.
- `npx tsc --noEmit` → 0 erros.
- `eslint`: limpo nos arquivos tocados. O `DataExplorerTable.tsx` já era reportado pela
  regra `local/no-secret-compare` (falso positivo em `col.key`) antes desta mudança —
  herdado, não introduzido aqui.
