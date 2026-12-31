#!/usr/bin/env node
/**
 * Lista o que muda ao ligar a chave `crm.integration` — um ponto de uso do hook
 * `useCRMIntegrationEnabled()` por linha, com TELA, EFEITO e RISCO.
 *
 * Por que existe (cartao N-186, item 93 do inventario de melhorias, P2):
 * `useCRMIntegrationEnabled` e o kill switch fail-closed do CRM externo — devolve
 * `true` somente quando a flag de BUILD (`isExternalConfigured`, isto e,
 * `VITE_CRM_INTEGRATION_ENABLED === 'true'`) E a chave de RUNTIME `crm.integration`
 * (tabela `feature_flags`, lida por `useFeatureFlag`) estao ligadas. Quem o dono liga
 * e a chave de runtime. Antes de ligar para todos, esta lista mostra exatamente quais
 * telas e selos mudam e quais consultas passam a sair para o CRM externo — e o
 * documento `docs/audits/FLAG_IMPACTO_CRM_INTEGRATION_2026-10-09.md` (a
 * "flag-impacto.md" que o inventario de melhorias apontava como ausente).
 *
 * O documento e GERADO, nao escrito a mao: os pontos de uso saem da varredura de
 * `src/**` (fora de testes e do proprio hook) e se cruzam com o registro
 * TELA/EFEITO/RISCO abaixo. Uso sem registro aparece como `SEM IMPACTO DESCRITO`,
 * `--conferir` sai com codigo 1 e a guarda `crm-integration-flag-impact.unit.mjs`
 * (passo `node --test scripts/ci/*.unit.mjs` do ci.yml) acusa — a lista nunca fica
 * silenciosamente incompleta.
 *
 * Leitura estatica e offline: nada de rede, nada de banco, nada de producao.
 *
 * Uso:
 *   node scripts/ci/crm-integration-flag-impact.mjs              # imprime a lista (arquivo:linha)
 *   node scripts/ci/crm-integration-flag-impact.mjs --conferir   # exit 1 se a lista divergir do codigo
 *   node scripts/ci/crm-integration-flag-impact.mjs --escrever   # regrava o documento
 *
 * Codigos de saida: 0 = lista em dia; 1 = divergencia; 2 = uso invalido.
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
/** Documento gerado (a "flag-impacto.md" do inventario de melhorias). */
export const DOC_RELATIVO = 'docs/audits/FLAG_IMPACTO_CRM_INTEGRATION_2026-10-09.md';
/** Arquivo do proprio hook: a declaracao `function useCRMIntegrationEnabled()` nao e uso. */
export const ARQUIVO_DO_HOOK = 'src/hooks/system/useCRMIntegrationEnabled.ts';

/**
 * TELA / EFEITO / RISCO de cada ponto de uso, com a chave no formato do caminho
 * relativo ao repositorio (`src/...`). `efeito` descreve o que passa a existir ou a
 * ser consultado com a chave ligada; `risco` diz o que muda para o usuario/operacao —
 * inclusive o que a lista NAO muda (ex.: o selo VIP nao vem do CRM). Texto sem `|`
 * (a coluna do documento e uma tabela markdown).
 */
export const IMPACTO = {
  'src/components/inbox/contact-details/AIInsightsWidget.tsx': {
    tela: 'Inbox → ficha do contato → bloco de insights de IA (AIInsightsWidget)',
    efeito: 'Sai o aviso "Integracao com o CRM desligada." e o bloco passa a montar o AIInsightsBody, que consulta os insights do contato (useAIInsights) em vez de encerrar antes da consulta.',
    risco: 'Uma consulta de insights por ficha aberta; erro do lado da IA aparece dentro do bloco, e o caminho sem a chave (aviso curto) deixa de ser exercitado em producao com a chave ligada.',
  },
  'src/components/inbox/contact-details/ContactIntelligencePanel.tsx': {
    tela: 'Inbox → ficha do contato → inteligencia do contato (ContactIntelligencePanel: melhor horario, churn e resumo)',
    efeito: 'Sai o texto "Integracao com o CRM desligada." e o painel passa a renderizar briefing, melhor horario de contato e risco de churn (useContactIntelligence) para o contato aberto.',
    risco: 'Tres leituras por ficha aberta; contato sem historico suficiente passa a mostrar dados vazios em vez do aviso explicito de integracao desligada.',
  },
  'src/hooks/contacts/useContactSource.ts': {
    tela: 'Cabecalho do contato e listas de contatos — selo de origem dos dados (Zapp CRM x Singu CRM)',
    efeito: 'O selo de origem deixa de dizer "Zapp CRM" e passa a dizer "Singu CRM", sinalizando ao atendente que o dado exibido vem do CRM externo e nao do cadastro local.',
    risco: 'Muda apenas o rotulo: nenhuma consulta sai daqui. O risco e o rotulo afirmar CRM externo enquanto outra parte da ficha falha ao consultar, dando a impressao de que o dado e do Singu.',
  },
  'src/components/admin/AdminCRMDashboard.tsx': {
    tela: 'Admin → Painel CRM Externo (AdminCRMDashboard)',
    efeito: 'Sai o cartao "CRM externo nao configurado." e entra o painel: IntegrationHealth, 6 cartoes de metrica (Clientes, Scores RFM, Vendas, Interacoes, Fornecedores, Transportadoras) e os paineis TopCustomers, RFMDistribution e RecentSales — todos via useExternalSelect nas tabelas do CRM externo.',
    risco: 'Cada visita ao painel sai com varias consultas ao CRM externo (Edge crm-integration) em vez de uma tela vazia; credencial/RLS erradas do lado externo passam a aparecer como erro ou zero no lugar do cartao.',
  },
  'src/components/contacts/ContactsView.tsx': {
    tela: 'Contatos → barra de ferramentas ("Buscar no CRM") e dialogo de importacao',
    efeito: 'Aparece o botao "Buscar no CRM" na toolbar (ContactToolbar:171) e o ContactCRMDialog passa a poder ser montado (ContactsView:251): busca avancada do CRM 360 com filtros por vendedor, empresa, ramo, estado e segmento.',
    risco: 'O dialogo cria contato novo em contacts quando o telefone nao existe (nome, telefone, e-mail, empresa, cargo) e chama onImported para invalidar os agregados de contatos — escrita real no Zapp, alem da leitura do CRM.',
  },
  'src/components/crm360/CRM360ExplorerView.tsx': {
    tela: 'CRM 360 → Explorer (CRM360ExplorerView)',
    efeito: 'Sai o cartao "CRM Externo Nao Configurado" e entra o Explorer completo: abas (TABS), cartoes de estatistica e os dialogos de contato/empresa para editar dados do CRM externo.',
    risco: 'Tela de exploracao e edicao dos dados do CRM externo fica alcancavel pela rota do modulo; e a superficie mais ampla da lista em volume de consulta por aba.',
  },
  'src/hooks/integrations/useSyncToCRM.ts': {
    tela: 'Inbox → menu de acoes do contato (ContactActionButtons, item CrmSyncMenuItem) e sincronizacao automatica (CRMAutoSync)',
    efeito: 'O hook passa a enfileirar a sincronizacao da conversa no CRM externo (callCRMIntegration enqueueSync) e o item de menu "sincronizar com o CRM" fica ativo em vez de escondido por isConfigured.',
    risco: 'Acao de escrita por contato, a um clique no menu e tambem pelo CRMAutoSync; o enfileiramento sai em toda conversa com a chave ligada.',
  },
  'src/components/inbox/contact-details/ContactHeaderSection.tsx': {
    tela: 'Inbox → ficha do contato, cabecalho (ContactHeaderSection)',
    efeito: 'A ficha passa a buscar o contato no CRM (useExternalContact360) e a exibir os campos do CRM 360 (contact/company) ao lado dos dados locais.',
    risco: 'Uma consulta ao CRM externo por ficha aberta. O selo VIP NAO muda com a chave: ele le a tag "VIP" de contacts.tags (#241), nao o relationship_score do CRM.',
  },
  'src/components/inbox/search/GlobalSearchFilters.tsx': {
    tela: 'Inbox → busca global → filtros (GlobalSearchFilters)',
    efeito: 'Surge o toggle "CRM" na linha de tipos de resultado, ao lado de Conversas, Mensagens, Contatos e Acoes.',
    risco: 'O toggle sozinho nao consulta nada: quem decide e useGlobalSearchData (supervisor + consulta de 3+ caracteres). O tipo "crm" ja vem MARCADO por padrao no hook, entao a consulta ao CRM passa a sair sem o usuario ligar o filtro.',
  },
  'src/components/inbox/useGlobalSearchData.ts': {
    tela: 'Inbox → busca global (resultados)',
    efeito: 'Com o tipo "crm" marcado (padrao), supervisor e consulta de 3+ caracteres, a busca passa a chamar callCRMIntegration("rpc", search_contacts_advanced) e a devolver contatos do CRM junto dos resultados locais.',
    risco: 'Consulta RPC no CRM externo a cada busca do supervisor (com debounce); hoje a chamada nem e feita.',
  },
  'src/components/talkx/TalkXContactSelector.tsx': {
    tela: 'Talk X → passo 1, selecao de contatos — selo do CRM por linha',
    efeito: 'Cada linha de contato passa a mostrar o selo com a empresa e o RFM (TalkXCRMBadge), alimentado pelo lote useExternalContact360Batch; o selo so aparece quando o contato tem company_name no CRM.',
    risco: 'Uma consulta em lote ao CRM externo por lista (a lista pode ter milhares de contatos, o numero vem do pai); contatos sem retorno simplesmente nao recebem selo, sem aviso de falha.',
  },
  'src/hooks/crm/useAdvancedContactSearch.ts': {
    tela: 'Contatos → busca avancada do CRM (AdvancedCRMSearch, dentro do ContactCRMDialog)',
    efeito: 'A consulta paginada passa a ficar habilitada (enabled: authorized e crmEnabled e hasActiveFilters) e isConfigured vira true: os filtros consultam search_contacts_advanced e paginam resultados do CRM.',
    risco: 'Consulta ao CRM externo por combinacao de filtro; erro da fonte deixa de significar "nao configurado" e passa a aparecer como erro de consulta na tela.',
  },
  'src/hooks/crm/useContactIntelligence.ts': {
    tela: 'Inbox → cabecalho do chat (ChatHeader) e painel de inteligencia (ContactIntelligencePanel)',
    efeito: 'A consulta contactLookup/intelligence do contato fica habilitada (cache 15 min) e alimenta briefing e insights da conversa.',
    risco: 'Uma consulta por contato, em dois consumidores. Falha da IA/CRM e engolida no proprio hook (catch devolve null), entao "nao ha inteligencia" e "a consulta falhou" chegam iguais na tela — ponto fora do escopo deste cartao.',
  },
  'src/hooks/crm/useContactSidebar.ts': {
    tela: 'Inbox → ficha do contato → secoes laterais (ContactSidebarSections)',
    efeito: 'A consulta getContactSidebar fica habilitada e o status do hook deixa de ser "disabled" (passa a loading/ok/not_found/error conforme a resposta).',
    risco: 'Uma consulta por contato aberto; sem contactId continua "disabled" (a UI nao fica em loader infinito).',
  },
  'src/hooks/crm/useEmailContactContext.ts': {
    tela: 'E-mail → painel do contato no topico (EmailContactPanel)',
    efeito: 'A consulta de contexto do contato do e-mail fica habilitada (usuario + conta + topico) e o status passa de "disabled" para loading/available; "permission_denied" quando o CRM recusa a visao e "disabled" quando a propria Edge diz que a integracao esta desligada.',
    risco: 'Uma consulta por topico aberto; os estados de recusa do CRM (not visible, integration is disabled) passam a ter tela propria em vez de tudo cair em "disabled".',
  },
  'src/hooks/crm/useExternalCargos.ts': {
    tela: 'Contatos → formulario do contato (ContactForm) e dialogos de edicao — opcoes de cargo',
    efeito: 'A lista de cargos distintos do CRM externo (fetchUniqueRoles, cache 30 min) deixa de vir vazia e passa a ser a origem das opcoes de cargo.',
    risco: 'Valores do CRM externo entram como opcao de cadastro no Zapp; fonte fora do padrao aparece no formulario.',
  },
  'src/hooks/crm/useExternalContact360.ts': {
    tela: 'Inbox → cabecalho do chat, ficha do contato e painel CRM 360 (ExternalContact360Panel)',
    efeito: 'A consulta getContact360 do contato fica habilitada (cache 10 min, retry 1) e os paineis de CRM 360 da conversa e da ficha passam a montar com dados em vez de nao aparecer.',
    risco: 'Uma consulta por contato, compartilhada por tres consumidores; o painel nao renderiza nada enquanto carrega ou em erro (so o skeleton), sem mensagem de falha ao operador.',
  },
  'src/hooks/crm/useExternalContact360Batch.ts': {
    tela: 'Talk X (selecao de contatos) e Contatos (lista, lista agrupada e tabela: ContactContentArea, ContactGroupedList, ContactsTable)',
    efeito: 'A consulta em lote getContact360Batch passa a rodar quando recebe contatos (enabled: crmEnabled e contatos.length > 0) e isConfigured vira true.',
    risco: 'Carga em lote no CRM externo por lista de contatos, com a chave do cache montada por id e telefone; hoje a consulta nem sai.',
  },
  'src/hooks/crm/useExternalEmpresas.ts': {
    tela: 'Contatos → formulario do contato (ContactForm) e dialogos de edicao — opcoes de empresa',
    efeito: 'A lista de empresas distintas do CRM externo (fetchUniqueCompanies, cache 30 min) deixa de vir vazia e passa a ser a origem das opcoes de empresa.',
    risco: 'Valores do CRM externo entram como opcao de cadastro no Zapp; volume da lista depende do CRM externo.',
  },
  'src/hooks/integrations/useExternalDB.ts': {
    tela: 'CRM 360 e Admin → consultas diretas ao banco do CRM externo (useExternalSelect e useExternalRPC; consumidores AdminCRMDashboard e CRM360StatsCards)',
    efeito: 'As duas consultas genericas passam a ficar habilitadas (enabled e crmEnabled): useExternalSelect devolve linhas de qualquer tabela permitida do CRM externo e useExternalRPC devolve o resultado de qualquer RPC.',
    risco: 'E a porta generica de leitura do banco externo (tabela, select, filtros, ordenacao, limite e offset vem das telas); erro de credencial ou de RLS do lado externo aparece no painel que estiver usando o hook.',
  },
  'src/hooks/integrations/useSyncToCRM.ts': {
    tela: 'Inbox → menu de acoes do contato (CrmSyncMenuItem) e sincronizacao automatica da conversa (CRMAutoSync, montado no ChatPanel)',
    efeito: 'A mutation deixa de devolver null (if (!crmEnabled) return null) e passa a enfileirar a sincronizacao da conversa no CRM (callCRMIntegration enqueueSync); isConfigured vira true e o botao manual passa a existir.',
    risco: 'E a unica ESCRITA externa da lista: alem do clique manual, o CRMAutoSync (invisivel) passa a sincronizar sozinho a conversa que fica com status resolved — os dados de atendimento saem do Zapp para o CRM.',
  },
};

/** Um arquivo que PODE conter uso de producao: fora de testes, do hook e de tipos. */
export function ehFonteDeProducao(caminhoRelativo) {
  if (caminhoRelativo === ARQUIVO_DO_HOOK) return false;
  if (caminhoRelativo.includes('/__tests__/')) return false;
  if (/\.(test|spec)\.tsx?$/.test(caminhoRelativo)) return false;
  return !caminhoRelativo.endsWith('.d.ts');
}

/** Linhas de CHAMADA do hook num texto (a declaracao, o import e comentario nao contam). */
export function linhasComUso(texto) {
  const linhas = [];
  const conteudo = String(texto).split('\n');
  for (const [indice, linha] of conteudo.entries()) {
    const limpa = linha.trimStart();
    if (limpa.startsWith('//') || limpa.startsWith('*') || limpa.startsWith('/*')) continue;
    if (/\buseCRMIntegrationEnabled\s*\(/.test(linha)) linhas.push(indice + 1);
  }
  return linhas;
}

/** Caminhos de todos os .ts/.tsx sob `dir`, em ordem estavel. */
function arquivosTs(dir) {
  const saida = [];
  const pilha = [dir];
  while (pilha.length > 0) {
    const atual = pilha.pop();
    const entradas = readdirSync(atual, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entrada of entradas) {
      const completo = join(atual, entrada.name);
      if (entrada.isDirectory()) pilha.push(completo);
      else if (/\.tsx?$/.test(entrada.name)) saida.push(completo);
    }
  }
  return saida.sort();
}

/**
 * Pontos de uso na arvore real (padrao `src/`), como `{ arquivo, linha }` com o
 * caminho no formato do repositorio. Varredura estatica, offline.
 */
export function listarUsos(raizSrc = join(RAIZ, 'src')) {
  const usos = [];
  for (const absoluto of arquivosTs(raizSrc)) {
    const arquivo = `src/${relative(raizSrc, absoluto).split(sep).join('/')}`;
    if (!ehFonteDeProducao(arquivo)) continue;
    for (const linha of linhasComUso(readFileSync(absoluto, 'utf8'))) usos.push({ arquivo, linha });
  }
  return usos.sort((a, b) => a.arquivo.localeCompare(b.arquivo) || a.linha - b.linha);
}

/** Cruza os usos com o registro: o que ficou sem impacto descrito e o que sobrou registrado. */
export function conferirImpacto(usos, impacto = IMPACTO) {
  const arquivos = [...new Set(usos.map((uso) => uso.arquivo))].sort();
  const semImpacto = arquivos.filter((arquivo) => !Object.hasOwn(impacto, arquivo));
  const semUso = Object.keys(impacto).filter((arquivo) => !arquivos.includes(arquivo)).sort();
  return { semImpacto, semUso };
}

const SEM_IMPACTO = 'SEM IMPACTO DESCRITO';

/** Documento markdown gerado a partir dos usos (nao editar a mao o arquivo de saida). */
export function gerarDocumento(usos, impacto = IMPACTO) {
  const porArquivo = new Map();
  for (const { arquivo } of usos) porArquivo.set(arquivo, (porArquivo.get(arquivo) ?? 0) + 1);
  const arquivos = [...porArquivo.keys()].sort();
  const semImpacto = arquivos.filter((arquivo) => !Object.hasOwn(impacto, arquivo));

  const cabecalho = [
    '# Flag `crm.integration` — o que muda ao ligar (CRM 360 · cartao N-186)',
    '',
    'Documento GERADO por `node scripts/ci/crm-integration-flag-impact.mjs --escrever`; nao editar a mao.',
    'A guarda `scripts/ci/crm-integration-flag-impact.unit.mjs` (passo `node --test scripts/ci/*.unit.mjs` do ci.yml)',
    'confere que todo uso de `useCRMIntegrationEnabled()` em `src/**` aparece nesta lista.',
    '',
    'Fonte: varredura de `src/**/*.{ts,tsx}` fora de `__tests__/`, `*.test.*`, `*.spec.*` e do proprio hook.',
    'Contrato do hook: fail-closed — devolve `true` so com a flag de BUILD `VITE_CRM_INTEGRATION_ENABLED`',
    '(`isExternalConfigured`) E a chave de RUNTIME `crm.integration` (`feature_flags`, revalidada a cada 5 min por',
    '`useFeatureFlag`) ligadas. A lista abaixo assume a flag de build ligada: o que o dono liga e a chave de runtime.',
    '',
    `Totais: ${usos.length} ponto(s) de uso em ${arquivos.length} arquivo(s).`,
    '',
    '| # | Tela / consumidor | Arquivo (usos) | Efeito ao ligar | Risco ao ligar |',
    '|---|---|---|---|---|',
  ];

  const linhas = arquivos.map((arquivo, indice) => {
    const registro = impacto[arquivo];
    const quantidade = `${porArquivo.get(arquivo)} uso(s)`;
    if (!registro) return `| ${indice + 1} | — | \`${arquivo}\` (${quantidade}) | ${SEM_IMPACTO} | ${SEM_IMPACTO} |`;
    return `| ${indice + 1} | ${registro.tela} | \`${arquivo}\` (${quantidade}) | ${registro.efeito} | ${registro.risco} |`;
  });

  const rodape = [
    '',
    '## Pontos de uso sem impacto descrito',
    '',
    semImpacto.length === 0
      ? 'Nenhum: todo ponto de uso da varredura tem entrada no registro do gerador.'
      : semImpacto.map((arquivo) => `- \`${arquivo}\``).join('\n'),
    '',
    '## Como manter',
    '',
    'Uso novo do hook: registre TELA/EFEITO/RISCO em `scripts/ci/crm-integration-flag-impact.mjs` e rode',
    '`node scripts/ci/crm-integration-flag-impact.mjs --escrever`. Sem o registro, a guarda fica vermelha com o',
    'caminho do arquivo faltante (e `--conferir` sai com codigo 1).',
    '',
  ];

  return [...cabecalho, ...linhas, ...rodape].join('\n');
}

function principal() {
  const args = process.argv.slice(2);
  const conhecidos = ['--conferir', '--escrever'];
  const invalido = args.find((arg) => !conhecidos.includes(arg));
  if (invalido) {
    console.error(`ERRO: argumento invalido "${invalido}". Uso: [--conferir] [--escrever]`);
    process.exit(2);
  }
  const usos = listarUsos();
  if (args.includes('--escrever')) {
    const destino = join(RAIZ, DOC_RELATIVO);
    writeFileSync(destino, gerarDocumento(usos), 'utf8');
    console.log(`crm-integration-flag-impact: documento regravado em ${DOC_RELATIVO}`);
  }
  const { semImpacto, semUso } = conferirImpacto(usos);
  if (!args.includes('--escrever')) {
    for (const { arquivo, linha } of usos) {
      const marca = semImpacto.includes(arquivo) ? ` ${SEM_IMPACTO}` : '';
      console.log(`${arquivo}:${linha}${marca}`);
    }
    console.log(`crm-integration-flag-impact: ${usos.length} uso(s) em ${new Set(usos.map((u) => u.arquivo)).size} arquivo(s)`);
  }
  if (semImpacto.length > 0 || semUso.length > 0) {
    for (const arquivo of semImpacto) console.error(`uso sem TELA/EFEITO/RISCO: ${arquivo}`);
    for (const arquivo of semUso) console.error(`registro sem uso no codigo: ${arquivo}`);
    process.exit(1);
  }
  if (args.includes('--conferir') || args.includes('--escrever')) {
    console.log(`crm-integration-flag-impact: OK — lista em dia com ${DOC_RELATIVO}`);
  }
  return 0;
}

if (process.argv[1] && statSync(process.argv[1]).isFile() && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exit(principal());
}
