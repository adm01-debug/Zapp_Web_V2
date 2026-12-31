/**
 * N-135 — Ajuda do Talk X: "Mais vistos".
 *
 * Só apresenta: as contagens (`article_id` e números, nunca o usuário) e o índice
 * vêm da `TalkXHelpCenter`, que já lê a RPC `talkx_help_top_topics` para ordenar os
 * tópicos. A leitura também é gravada lá, no artigo ativo: gravar no clique
 * contaria a mesma abertura duas vezes.
 */
import { findHelpDoc, type TalkXHelpDoc } from './help/talkxHelpIndex';
import type { TalkXHelpTopTopic } from './help/talkxTopTopics';

/** Quantos artigos cabem na lista; a RPC devolve até 50. */
const MAX_MAIS_VISTOS = 5;

export interface TalkXHelpProps {
  top: TalkXHelpTopTopic[];
  docs: TalkXHelpDoc[];
  onOpenArticle: (doc: TalkXHelpDoc) => void;
}

export function TalkXHelp({ top, docs, onOpenArticle }: TalkXHelpProps) {
  // Artigo removido do índice não abre nada, então não ocupa lugar na lista.
  const itens = top
    .flatMap(({ article_id, views }) => {
      const doc = findHelpDoc(docs, article_id);
      return doc ? [{ doc, views }] : [];
    })
    .slice(0, MAX_MAIS_VISTOS);

  if (itens.length === 0) return null;

  return (
    <section aria-label="Artigos mais vistos" className="space-y-3">
      <div>
        <h2 className="text-sm font-semibold text-foreground">Mais vistos</h2>
        <p className="text-2xs text-muted-foreground">O que o time mais leu nos últimos 90 dias.</p>
      </div>
      <ol className="space-y-2">
        {itens.map(({ doc, views }) => (
          <li key={doc.id} className="list-none">
            <button
              type="button"
              onClick={() => onOpenArticle(doc)}
              className="flex w-full items-center gap-3 rounded-lg border border-border/60 bg-input/40 px-3 py-2.5 text-left transition-colors hover:border-border hover:bg-muted/40"
            >
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{doc.title}</span>
              <span className="shrink-0 text-2xs text-muted-foreground">
                {views} {views === 1 ? 'visualização' : 'visualizações'}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
