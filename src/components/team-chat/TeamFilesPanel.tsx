import { useEffect, useState } from 'react';
import { AlertCircle, Download, FileText, Image as ImageIcon, Loader2, Music, Paperclip, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useResolvedStorageUrl } from '@/hooks/storage/useResolvedStorageUrl';
import { TeamFileItem, TeamFileKind, useTeamFiles } from '@/hooks/team-chat/useTeamFiles';
import { cn } from '@/lib/utils';

const KIND_LABEL: Record<TeamFileKind, string> = {
  image: 'Imagem',
  document: 'Documento',
  audio: 'Áudio',
  other: 'Outro',
};

const KIND_ICON: Record<TeamFileKind, typeof FileText> = {
  image: ImageIcon,
  document: FileText,
  audio: Music,
  other: Paperclip,
};

const FILTROS: { value: TeamFileKind | null; label: string }[] = [
  { value: null, label: 'Todos' },
  { value: 'image', label: 'Imagens' },
  { value: 'document', label: 'Documentos' },
  { value: 'audio', label: 'Áudios' },
  { value: 'other', label: 'Outros' },
];

/** Espera antes de ir ao banco: digitar o nome não dispara uma consulta por letra. */
const BUSCA_DEBOUNCE_MS = 300;

function formatarData(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-BR');
}

/** Uma linha da lista: resolve a URL assinada só quando o item aparece. */
function TeamFileRow({ file }: { file: TeamFileItem }) {
  const { url, isLoading } = useResolvedStorageUrl(file.source);
  const Icon = KIND_ICON[file.kind];
  return (
    <li className="flex items-center gap-2 rounded-lg border border-border p-2">
      <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <a
          href={url || undefined}
          target="_blank"
          rel="noopener noreferrer"
          className={cn('block truncate text-sm hover:underline', !url && 'pointer-events-none')}
          title={file.name}
        >
          {file.name}
        </a>
        <p className="truncate text-[11px] text-muted-foreground">
          {file.senderName} · {formatarData(file.createdAt)} · {KIND_LABEL[file.kind]}
        </p>
      </div>
      {isLoading && <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin text-muted-foreground" aria-hidden="true" />}
      {url && (
        <a
          href={url}
          download={file.name}
          className="text-muted-foreground hover:text-foreground"
          aria-label={`Baixar ${file.name}`}
        >
          <Download className="h-4 w-4" />
        </a>
      )}
    </li>
  );
}

/**
 * "Arquivos da Equipe" — aba de anexos da conversa de time.
 * O hook `useTeamFiles` (paginado por cursor, com busca e tipo) já existia sem
 * nenhuma tela; este é o painel que faltava.
 */
export function TeamFilesPanel({ className }: { className?: string }) {
  const [termo, setTermo] = useState('');
  const [busca, setBusca] = useState('');
  const [kind, setKind] = useState<TeamFileKind | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setBusca(termo), BUSCA_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [termo]);

  const { items, isLoading, isError, hasMore, isFetchingNextPage, fetchNextPage, refetch } = useTeamFiles({
    search: busca,
    kind,
  });

  return (
    <section
      className={cn('border-b border-border bg-card px-3 py-2', className)}
      aria-label="Arquivos da equipe"
    >
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            value={termo}
            onChange={(e) => setTermo(e.target.value)}
            placeholder="Buscar arquivo pelo nome..."
            aria-label="Buscar arquivo pelo nome"
            className="h-8 pl-7 text-sm"
          />
        </div>
        <Button
          size="icon"
          variant="ghost"
          className="h-8 w-8 shrink-0"
          onClick={() => setTermo('')}
          aria-label="Limpar busca de arquivos"
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por tipo de arquivo">
        {FILTROS.map((filtro) => (
          <button
            key={filtro.label}
            type="button"
            onClick={() => setKind(filtro.value)}
            aria-pressed={kind === filtro.value}
            className={cn(
              'rounded-full border px-2.5 py-0.5 text-[11px] transition-colors',
              kind === filtro.value
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-border text-muted-foreground hover:bg-muted',
            )}
          >
            {filtro.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="mt-2 space-y-2">
          {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-11 w-full rounded-lg" />)}
        </div>
      ) : isError ? (
        <div role="alert" className="mt-2 flex items-center justify-center gap-2 py-4 text-sm text-destructive">
          <AlertCircle className="h-4 w-4" aria-hidden="true" /> Não foi possível carregar os arquivos.
          <Button variant="outline" size="sm" onClick={refetch}>Tentar novamente</Button>
        </div>
      ) : items.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted-foreground">
          {busca ? 'Nenhum arquivo encontrado' : 'Nenhum arquivo foi enviado nesta conversa'}
        </p>
      ) : (
        <>
          <ul className="mt-2 space-y-1.5">
            {items.map((file) => <TeamFileRow key={file.id} file={file} />)}
          </ul>
          {hasMore && (
            <div className="mt-2 flex justify-center">
              <Button
                variant="ghost"
                size="sm"
                className="gap-2 text-xs text-muted-foreground"
                disabled={isFetchingNextPage}
                onClick={() => { void fetchNextPage(); }}
              >
                {isFetchingNextPage && <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" aria-hidden="true" />}
                Carregar mais arquivos
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
