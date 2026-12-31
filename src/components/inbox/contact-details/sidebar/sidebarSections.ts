/**
 * Config das 3 seções do novo sidebar "Detalhes do Contato" (plano
 * PLANO_SIDEBAR_CONTATO_3_SECOES_100_ETAPAS_2026-10-02.md, etapa 44).
 *
 * O estado do accordion migra da chave antiga `contact-details-accordion-state`
 * (seções antigas: info, tags, timeline...) para a chave nova
 * `contact-sidebar-accordion-state@v2`: só os valores que existem nas seções
 * atuais sobrevivem; sobra vazia → default (todas abertas).
 *
 * `intelligence` (Inteligência comercial/CRM) entrou em 2026-10-12. Ela é
 * apenas mais um valor conhecido: a chave de storage NÃO muda, então a
 * preferência já salva do usuário é preservada intacta (nenhuma seção é
 * aberta ou fechada à força) — quem nunca gravou preferência recebe o default
 * com as seções abertas, e quem abrir a nova seção tem a escolha persistida.
 *
 * `delivery` (Entrega de mensagens: enviadas/entregues/lidas por hora) entrou em
 * 2026-10-16 e segue a MESMA regra de `intelligence`: valor conhecido a mais,
 * chave de storage intacta, preferência já salva preservada.
 *
 * `memoria` (Memória da conversa) e `atendimento` (SLA da 1ª resposta, score e
 * LGPD, perfil do WhatsApp) voltaram em 2026-11-12: eram painéis prontos que
 * tinham saído como "órfãos" (#1886/#2112). Também são valores conhecidos a
 * mais, mas ficam FORA de DEFAULT_OPEN_SECTIONS: começam recolhidas e só
 * buscam dado quando o atendente abre (o Radix desmonta o conteúdo fechado).
 *
 * `crm360` (Visão 360 do CRM externo: empresa, decisores, histórico de
 * interações, canais e redes) entrou em 2026-11-17, pela mesma regra de
 * `memoria`/`atendimento`: o hook e os tipos já existiam na main
 * (`useExternalContact360`, `types/contact360.ts`) e faltava só a tela. Valor
 * conhecido a mais, chave de storage intacta, e FORA de DEFAULT_OPEN_SECTIONS —
 * a consulta ao CRM externo só acontece quando o atendente abre a seção.
 *
 * `sla-timeline` (Linha do tempo de SLA) entrou em 2026-11-25 pela mesma regra de
 * `crm360`: `src/lib/slaTimeline.ts`, o hook `useContactSlaTimeline` e os testes já
 * estavam na main e faltava só a tela. Valor conhecido a mais, chave de storage
 * intacta, e FORA de DEFAULT_OPEN_SECTIONS — a leitura dos marcos só roda ao abrir.
 *
 * `campos` (Campos personalizados do contato) entrou em 2026-12-01 pela mesma regra:
 * a tabela `contact_custom_fields` e o hook `useContactCustomFields` já existiam e
 * faltava a tela de edição. Valor conhecido a mais, chave de storage intacta, e FORA
 * de DEFAULT_OPEN_SECTIONS — a leitura dos campos só roda ao abrir.
 *
 * `knowledge` (Base de Conhecimento no detalhe do contato) entrou em 2026-12-31 pela
 * mesma regra: `useKnowledgeBaseSearch` já estava na main e só o painel do detalhe
 * faltava (o `KnowledgeBaseSearchPanel` solto em `inbox/` era órfão). Valor conhecido
 * a mais, chave de storage intacta, e FORA de DEFAULT_OPEN_SECTIONS — a busca só roda
 * quando o atendente abre a seção.
 */
export const SIDEBAR_SECTIONS = ['professional', 'personal', 'singu', 'intelligence', 'delivery', 'memoria', 'atendimento', 'crm360', 'sla-timeline', 'campos', 'knowledge'] as const;
export type SidebarSectionValue = (typeof SIDEBAR_SECTIONS)[number];

export const DEFAULT_OPEN_SECTIONS: SidebarSectionValue[] = ['professional', 'personal', 'singu', 'intelligence', 'delivery'];

const STORAGE_KEY = 'contact-sidebar-accordion-state@v2';
const LEGACY_STORAGE_KEY = 'contact-details-accordion-state';

const KNOWN = new Set<string>(SIDEBAR_SECTIONS);

function validValues(parsed: unknown): string[] {
  if (!Array.isArray(parsed)) return [];
  return parsed.filter((v): v is string => typeof v === 'string' && KNOWN.has(v));
}

export function getStoredSidebarState(): string[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed: unknown = JSON.parse(stored);
      if (Array.isArray(parsed)) {
        const valid = validValues(parsed);
        // `[]` gravado por "recolher tudo" é preferência válida; valor com
        // itens desconhecidos (chave adulterada) cai no default.
        if (valid.length === parsed.length) return valid;
      }
    }
  } catch { /* storage indisponível */ }

  try {
    const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacy) {
      const valid = validValues(JSON.parse(legacy));
      if (valid.length > 0) {
        saveSidebarState(valid);
        return valid;
      }
    }
  } catch { /* storage indisponível */ }

  return [...DEFAULT_OPEN_SECTIONS];
}

export function saveSidebarState(value: string[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch { /* storage indisponível */ }
}

/** Animação de entrada das 3 seções (stagger 0,08s) — reaproveita o padrão do accordion antigo. */
export const sidebarSectionVariants = {
  hidden: { opacity: 0, y: 12 },
  visible: (i: number) => ({
    opacity: 1, y: 0,
    transition: { delay: 0.08 * i, duration: 0.3, ease: 'easeOut' as const },
  }),
};
