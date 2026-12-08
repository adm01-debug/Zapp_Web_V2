/**
 * F79 — região 03 do Multiplix com DADO REAL: aptidão, revisão e prévia.
 *
 * Antes esta região só trocava `{{empresa}}` no navegador e chamava isso de
 * prévia. As três respostas que o operador precisa antes de confirmar —
 * quem recebe (F49 `eligibility.summary`), o que está errado (F48 `validate`)
 * e o texto exato que sai (F48 `preview`) — já existiam na edge e não tinham
 * consumidor. Este componente é esse consumidor.
 *
 * A leitura é feita aqui, sem `react-query`: a tela do Multiplix é montada em
 * testes sem `QueryClientProvider` e a revisão é um dado efêmero do rascunho
 * aberto (sem cache compartilhado). Cada seção diz o que sabe: carregando,
 * erro com "tentar de novo", ou o dado real — nunca um valor inventado.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, CircleAlert, Loader2, MessageCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  fetchMultiplixEligibilitySummary,
  fetchMultiplixPreview,
  fetchMultiplixValidate,
  type MultiplixEligibilityRow,
  type MultiplixEligibilitySummary,
  type MultiplixPreview,
  type MultiplixValidate,
} from '@/hooks/integrations/useMultiplixReview';

const BUCKET_LABELS: Record<string, string> = {
  eligible: 'Recebe',
  no_destination: 'Sem destino',
  suppressed: 'Suprimido',
  out_of_scope: 'Fora do escopo',
  company_without_person: 'Empresa sem pessoa',
};

const BUCKET_HINTS: Record<string, string> = {
  no_destination: 'A empresa está no disparo, mas não tem telefone nem pessoa com número.',
  suppressed: 'O contato pediu para não receber mensagens (supressão ativa).',
  out_of_scope: 'A empresa não está no seu escopo de atendimento.',
  company_without_person: 'A empresa foi encontrada sem nenhuma pessoa vinculada.',
};

const TRANSIENT_LABELS: Array<[keyof MultiplixEligibilitySummary['transient'], string]> = [
  ['mediaPending', 'mídia ainda processando'],
  ['connectionUnavailable', 'conexão indisponível'],
  ['requiresTemplate', 'exige template aprovado'],
];

const MAX_ISSUES = 5;

type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

interface Resource<T> {
  status: LoadStatus;
  data: T | null;
  reload: () => void;
}

/**
 * Carrega um recurso quando `enabled` e verdadeiro, descartando a resposta que
 * chegar depois de a chave mudar (ou de o componente sair). `reload` refaz.
 *
 * O status e DERIVADO da chave resolvida, nao gravado: assim o efeito so chama
 * `setState` de dentro dos callbacks da promessa (nunca no corpo) e a tela nunca
 * pisca um dado de outro destinatario enquanto a nova consulta esta em curso.
 */
function useResource<T>(
  enabled: boolean,
  loader: () => Promise<T>,
  deps: ReadonlyArray<string | number | null>,
): Resource<T> {
  const [attempt, setAttempt] = useState(0);
  const requestSignature = `${deps.map((dep) => String(dep)).join('|')}#${attempt}`;
  const [entry, setEntry] = useState<{ requestSignature: string; data: T | null; failed: boolean } | null>(null);

  // Ref: a funcao de carga e recriada a cada render e nao deve reiniciar a
  // consulta — quem manda na vida util sao as `deps` e o `attempt`.
  const loaderRef = useRef(loader);
  useEffect(() => { loaderRef.current = loader; });

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    loaderRef.current()
      .then((data) => { if (!cancelled) setEntry({ requestSignature, data, failed: false }); })
      .catch(() => { if (!cancelled) setEntry({ requestSignature, data: null, failed: true }); });
    return () => { cancelled = true; };
  }, [requestSignature, enabled]);

  const resolved = entry !== null && entry.requestSignature === requestSignature ? entry : null;
  const status: LoadStatus = !enabled
    ? 'idle'
    : resolved === null ? 'loading' : resolved.failed ? 'error' : 'ready';

  return {
    status,
    data: resolved !== null && !resolved.failed ? resolved.data : null,
    reload: () => setAttempt((value) => value + 1),
  };
}

export interface MultiplixReviewPanelProps {
  /** Rascunho salvo. `null` = ainda não existe no servidor. */
  dispatchId: string | null;
  /** Empresa escolhida no "Visualizar como" (`company_id` do Singu). */
  companyId: string | null;
  /** Prévia local (fallback sem rascunho salvo). */
  fallbackText: string;
  /** Há seleção? Sem ela não há o que pré-visualizar. */
  hasSelection: boolean;
  /** Contador que força o recálculo depois de salvar o rascunho. */
  refreshKey?: number;
}

/** Escolhe a linha do resumo que corresponde à empresa da prévia. */
function pickRecipient(
  rows: MultiplixEligibilityRow[],
  companyId: string | null,
): MultiplixEligibilityRow | null {
  if (companyId) {
    const exact = rows.find((row) => row.companyId === companyId);
    if (exact) return exact;
  }
  return rows.find((row) => row.bucket === 'eligible') ?? rows[0] ?? null;
}

export function MultiplixReviewPanel({
  dispatchId,
  companyId,
  fallbackText,
  hasSelection,
  refreshKey = 0,
}: MultiplixReviewPanelProps) {
  const summary = useResource<MultiplixEligibilitySummary>(
    Boolean(dispatchId),
    () => fetchMultiplixEligibilitySummary(dispatchId as string),
    [dispatchId, refreshKey],
  );
  const recipient = useMemo(
    () => (summary.data ? pickRecipient(summary.data.rows, companyId) : null),
    [summary.data, companyId],
  );
  const validate = useResource<MultiplixValidate>(
    Boolean(dispatchId),
    () => fetchMultiplixValidate(dispatchId as string, recipient?.recipientId ?? null),
    [dispatchId, recipient?.recipientId ?? null, refreshKey],
  );
  const preview = useResource<MultiplixPreview>(
    Boolean(dispatchId) && recipient?.bucket === 'eligible',
    () => fetchMultiplixPreview(dispatchId as string, recipient?.recipientId as string),
    [dispatchId, recipient?.recipientId ?? null, refreshKey],
  );

  const transientNotes = summary.data
    ? TRANSIENT_LABELS.filter(([key]) => summary.data!.transient[key] > 0)
      .map(([key, label]) => `${summary.data!.transient[key]} ${label}`)
    : [];

  const issues = [...(validate.data?.errors ?? []), ...(validate.data?.warnings ?? [])];
  const hiddenIssues = Math.max(0, issues.length - MAX_ISSUES);
  const notEligibleHint = recipient && recipient.bucket !== 'eligible'
    ? `${recipient.companyName ?? 'esta empresa'} ${BUCKET_LABELS[recipient.bucket] ?? 'não recebe'}: ${
      BUCKET_HINTS[recipient.bucket] ?? recipient.eligibilityReason ?? ''
    }`
    : null;

  return (
    <div className="flex flex-col gap-3">
      {/* Aptidão: quem recebe de verdade. */}
      <section aria-label="Aptidão do disparo" data-testid="multiplix-aptidao" className="rounded-xl border border-border p-3">
        <p className="text-2xs font-bold uppercase tracking-widest text-muted-foreground">Quem recebe</p>

        {!dispatchId ? (
          <p className="mt-1 text-sm text-muted-foreground">
            Salve o rascunho para conferir quem recebe, quem fica de fora e por quê.
          </p>
        ) : summary.status === 'loading' ? (
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" aria-hidden="true" />
            Conferindo o público…
          </p>
        ) : summary.status === 'error' ? (
          <div className="mt-1 flex items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">Não foi possível conferir o público agora.</p>
            <Button size="sm" variant="outline" onClick={summary.reload}>Tentar de novo</Button>
          </div>
        ) : summary.data ? (
          <div className="mt-1.5 flex flex-col gap-1.5">
            <p className="text-sm text-foreground">
              <strong>{summary.data.eligible}</strong> de {summary.data.total} recebem
              {summary.data.queryPhrase ? <span className="text-muted-foreground"> · {summary.data.queryPhrase}</span> : null}
            </p>
            <ul className="flex flex-wrap gap-1.5">
              {([
                ['no_destination', summary.data.noDestination],
                ['suppressed', summary.data.suppressed],
                ['out_of_scope', summary.data.outOfScope],
                ['company_without_person', summary.data.companyWithoutPerson],
              ] as Array<[string, number]>).filter(([, value]) => value > 0).map(([bucket, value]) => (
                <li
                  key={bucket}
                  className="rounded-md border border-border px-1.5 py-0.5 text-2xs text-muted-foreground"
                  title={BUCKET_HINTS[bucket] ?? ''}
                >
                  {value} {BUCKET_LABELS[bucket] ?? bucket}
                </li>
              ))}
            </ul>
            {transientNotes.length > 0 && (
              <p className="text-2xs text-muted-foreground">
                Barreira passageira em {transientNotes.join(', ')} — conta como quem recebe e se resolve sozinha.
              </p>
            )}
          </div>
        ) : null}
      </section>

      {/* Revisão: o que impede ou atrapalha o envio. */}
      <section aria-label="Revisão do disparo" data-testid="multiplix-revisao" className="rounded-xl border border-border p-3">
        <p className="text-2xs font-bold uppercase tracking-widest text-muted-foreground">Revisão</p>

        {!dispatchId ? (
          <p className="mt-1 text-sm text-muted-foreground">
            A revisão de variáveis e campos ausentes aparece depois de salvar o rascunho.
          </p>
        ) : validate.status === 'loading' ? (
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" aria-hidden="true" />
            Revisando a mensagem…
          </p>
        ) : validate.status === 'error' ? (
          <div className="mt-1 flex items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">Não foi possível revisar a mensagem agora.</p>
            <Button size="sm" variant="outline" onClick={validate.reload}>Tentar de novo</Button>
          </div>
        ) : validate.data ? (
          <div className="mt-1.5 flex flex-col gap-1.5">
            {issues.length === 0 ? (
              <p className="flex items-center gap-1.5 text-sm text-foreground">
                <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
                Nenhum problema encontrado.
              </p>
            ) : (
              <ul className="flex flex-col gap-1">
                {issues.slice(0, MAX_ISSUES).map((issue, index) => (
                  <li
                    key={`${issue.code}-${issue.blockId}-${issue.placeholder ?? index}`}
                    className="flex items-start gap-1.5 text-sm text-foreground"
                  >
                    <CircleAlert
                      className={issue.code === 'multiplix_missing_field'
                        ? 'mt-0.5 h-4 w-4 shrink-0 text-warning'
                        : 'mt-0.5 h-4 w-4 shrink-0 text-destructive'}
                      aria-hidden="true"
                    />
                    <span>
                      {issue.message}
                      {issue.placeholder ? <span className="text-muted-foreground"> · {issue.placeholder}</span> : null}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {hiddenIssues > 0 && (
              <p className="text-2xs text-muted-foreground">+{hiddenIssues} outro(s) aviso(s)</p>
            )}
            {validate.data.summary.exclusao > 0 && (
              <p className="text-2xs text-muted-foreground">
                {validate.data.summary.exclusao} variável(is) sem dado: o trecho é omitido no envio, nunca preenchido com valor inventado.
              </p>
            )}
          </div>
        ) : null}
      </section>

      {/* Prévia: o texto que sai, do destinatário escolhido. */}
      <section aria-label="Prévia da mensagem" data-testid="multiplix-previa" className="flex flex-col gap-2">
        <p className="text-center text-2xs uppercase tracking-wider text-muted-foreground">
          Prévia da mensagem · não enviada
        </p>

        {!hasSelection ? (
          <p className="text-sm text-muted-foreground">Selecione ao menos uma empresa para ver a prévia.</p>
        ) : preview.data ? (
          <div className="ml-3 flex flex-col gap-2">
            {preview.data.blocks.map((block) => (
              <div
                key={block.block_id || block.block_order || block.text}
                data-testid={`multiplix-previa-bloco-${block.block_type}`}
                className="rounded-xl border border-border bg-muted/20 p-3 text-sm text-foreground whitespace-pre-wrap break-words"
              >
                {block.text}
                {block.block_type !== 'text' && (
                  <p className="mt-1 flex items-center gap-1 text-2xs text-muted-foreground">
                    <MessageCircle className="h-3 w-3" aria-hidden="true" />
                    {block.block_type === 'voice_ai'
                      ? 'Áudio gerado por IA'
                      : block.block_type === 'audio_recorded' ? 'Áudio gravado' : 'Arquivo'}
                  </p>
                )}
              </div>
            ))}
            {preview.data.blocks.length === 0 && (
              <p className="text-sm text-muted-foreground">O disparo ainda não tem bloco de mensagem.</p>
            )}
          </div>
        ) : preview.status === 'loading' ? (
          <p className="ml-3 flex items-center gap-1.5 text-sm text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" aria-hidden="true" />
            Montando a prévia com o texto real…
          </p>
        ) : (
          <div className="ml-3 flex flex-col gap-1.5">
            <div className="rounded-xl border border-dashed border-border bg-muted/10 p-3 text-sm text-foreground whitespace-pre-wrap break-words">
              {fallbackText}
            </div>
            <p className="text-2xs text-muted-foreground">
              {preview.status === 'error'
                ? 'Prévia local (não foi possível montar a prévia real agora).'
                : notEligibleHint ?? (dispatchId
                  ? 'Prévia local (o envio pode diferir).'
                  : 'Prévia local · as variáveis são substituídas no envio.')}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
