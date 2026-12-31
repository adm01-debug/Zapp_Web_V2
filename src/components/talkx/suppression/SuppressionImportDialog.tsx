/**
 * E53 — importar a lista de supressão de uma planilha.
 *
 * A tela 06 só tinha "Adicionar contato" um por vez. Quem recebe a lista de
 * opt-outs de um evento, de outro sistema ou do comercial precisa colar
 * centenas de números. O arquivo é lido aqui (`talkxSuppressionFile`), o resumo
 * é mostrado ANTES de gravar (quantos entram, quantos o arquivo tem inválidos,
 * quantos já estão na lista) e a gravação sai pelo mesmo formulário do
 * "Adicionar" — motivo, origem e autor —, sem abrir um segundo caminho.
 */
import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileInput, Upload } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PrimaryButton, GhostButton } from '@/components/dashboard/overview/DashboardCard';
import { TalkXDialogShell } from '../kit/dialogs';
import {
  chaveDoTelefone,
  baixarModeloDeSupressao,
  parseSuppressionFile,
  parseSuppressionRecords,
  parseSuppressionTxt,
  SUPPRESSION_FILE_MAX_BYTES,
  SUPPRESSION_FILE_MAX_ROWS,
  type SuppressionImportRow,
} from './talkxSuppressionFile';
import { readXlsxRows } from './xlsxRows';

export interface SuppressionImportPayload {
  telefone: string;
  motivo: string;
  observacao?: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  /** Motivos do catálogo (`useTalkXSuppressionReasons`), já ativos. */
  reasons: readonly { code: string; label: string }[];
  /** Chaves (`chaveDoTelefone`) que já estão suprimidas hoje. */
  jaSuprimidos: ReadonlySet<string>;
  onImport: (rows: SuppressionImportPayload[], reasonCode: string) => Promise<{ inseridos: number; falhas: number }>;
}

const PROBLEMAS_VISIVEIS = 5;

export function SuppressionImportDialog({ open, onClose, reasons, jaSuprimidos, onImport }: Props) {
  const [rows, setRows] = useState<SuppressionImportRow[] | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [fileError, setFileError] = useState<string | null>(null);
  const [reasonCode, setReasonCode] = useState<string>('');
  const [isImporting, setIsImporting] = useState(false);
  const [resultado, setResultado] = useState<{ inseridos: number; falhas: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const motivoEscolhido = reasons.find((r) => r.code === reasonCode) ?? reasons[0];

  const resumo = useMemo(() => {
    const linhas = rows ?? [];
    const validas: SuppressionImportRow[] = [];
    let invalidas = 0;
    let repetidas = 0;
    for (const r of linhas) {
      if (r.problema === 'Repetido no arquivo') repetidas++;
      else if (r.problema) invalidas++;
      else if (jaSuprimidos.has(chaveDoTelefone(r.telefone) ?? '')) repetidas++;
      else validas.push(r);
    }
    return { linhas, validas, invalidas, repetidas };
  }, [rows, jaSuprimidos]);

  const limpar = () => {
    setRows(null);
    setFileName('');
    setFileError(null);
    setResultado(null);
    setIsImporting(false);
  };

  const fechar = () => {
    limpar();
    onClose();
  };

  const lerArquivo = async (file: File) => {
    setFileError(null);
    setRows(null);
    setResultado(null);
    if (file.size > SUPPRESSION_FILE_MAX_BYTES) {
      setFileError(`Arquivo muito grande (${(file.size / 1024 / 1024).toFixed(1)} MB). Máximo: 2 MB.`);
      return;
    }
    const extensao = /\.(csv|txt|xlsx)$/i.exec(file.name)?.[1].toLowerCase();
    if (!extensao) {
      setFileError('Formato não suportado. Use um arquivo .xlsx, .csv ou .txt.');
      return;
    }
    let lidas: SuppressionImportRow[];
    try {
      if (extensao === 'xlsx') lidas = parseSuppressionRecords(await readXlsxRows(await file.arrayBuffer()));
      else if (extensao === 'txt') lidas = parseSuppressionTxt(await file.text());
      else lidas = parseSuppressionFile(await file.text());
    } catch (e) {
      setFileError(e instanceof Error ? e.message : 'Não foi possível ler o arquivo.');
      return;
    }
    if (lidas.length > SUPPRESSION_FILE_MAX_ROWS) {
      setFileError(`A planilha tem ${lidas.length} linhas. Máximo: ${SUPPRESSION_FILE_MAX_ROWS} por arquivo.`);
      return;
    }
    if (lidas.length === 0) {
      setFileError('Nenhum telefone encontrado no arquivo. A primeira coluna precisa ter o número.');
      return;
    }
    setFileName(file.name);
    setRows(lidas);
  };

  const importar = async () => {
    if (!motivoEscolhido || resumo.validas.length === 0) return;
    setIsImporting(true);
    try {
      const payload = resumo.validas.map((r) => ({
        telefone: r.telefone,
        motivo: motivoEscolhido.label,
        observacao: r.observacao,
      }));
      const r = await onImport(payload, motivoEscolhido.code);
      setResultado(r);
    } catch (e) {
      setFileError(e instanceof Error ? e.message : 'Não foi possível importar a lista.');
    } finally {
      setIsImporting(false);
    }
  };

  const problemas = (rows ?? []).filter((r) => r.problema);

  return (
    <TalkXDialogShell
      open={open}
      onClose={fechar}
      title="Importar lista de supressão"
      description="Planilha Excel ou CSV com uma linha por telefone. Quem entra aqui deixa de receber campanhas, segmentos e automações."
      className="max-w-2xl"
      footer={
        resultado ? (
          <PrimaryButton onClick={fechar}>Concluir</PrimaryButton>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <GhostButton onClick={() => fileRef.current?.click()} disabled={isImporting}>
              <FileInput className="h-4 w-4" /> Escolher arquivo
            </GhostButton>
            <div className="flex gap-2">
              <GhostButton onClick={fechar} disabled={isImporting}>Cancelar</GhostButton>
              <PrimaryButton
                onClick={importar}
                disabled={isImporting || !rows || resumo.validas.length === 0 || !motivoEscolhido}
              >
                {isImporting ? 'Importando…' : `Importar ${resumo.validas.length || ''}`.trim()}
              </PrimaryButton>
            </div>
          </div>
        )
      }
    >
      <div className="space-y-4 py-1">
        <input
          ref={fileRef}
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.csv,text/csv,.txt,text/plain"
          className="sr-only"
          aria-label="Arquivo Excel, CSV ou TXT da lista de supressão"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void lerArquivo(f);
          }}
        />

        {!rows && !resultado && (
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files[0];
              if (f) void lerArquivo(f);
            }}
            className={cn(
              'flex w-full flex-col items-center gap-2 rounded-xl border border-dashed border-border bg-muted/30 px-4 py-8',
              'text-xs text-foreground-secondary transition-colors hover:border-primary/50 hover:bg-muted/50',
            )}
          >
            <Upload className="h-6 w-6 text-foreground-tertiary" />
            <span className="font-medium text-foreground">Escolher a planilha ou arraste para aqui</span>
            <span>Colunas aceitas: <b className="text-foreground">telefone</b> (obrigatória), motivo, observacao · até 500 linhas / 2 MB</span>
          </button>
        )}

        {!rows && !resultado && (
          <button
            type="button"
            onClick={baixarModeloDeSupressao}
            className="mx-auto block text-2xs font-semibold text-foreground-secondary underline hover:text-foreground"
          >
            Baixar modelo da planilha
          </button>
        )}

        {fileName && !resultado && (
          <p className="text-xs text-foreground-secondary">
            Arquivo: <b className="text-foreground">{fileName}</b>
          </p>
        )}

        {fileError && (
          <p role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {fileError}
          </p>
        )}

        {rows && !resultado && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-lg border border-border bg-card p-3">
                <p className="text-2xs uppercase tracking-wide text-foreground-tertiary">Entram</p>
                <p className="text-lg font-semibold text-foreground">{resumo.validas.length}</p>
              </div>
              <div className="rounded-lg border border-border bg-card p-3">
                <p className="text-2xs uppercase tracking-wide text-foreground-tertiary">Já na lista</p>
                <p className="text-lg font-semibold text-foreground">{resumo.repetidas}</p>
              </div>
              <div className="rounded-lg border border-border bg-card p-3">
                <p className="text-2xs uppercase tracking-wide text-foreground-tertiary">Inválidas</p>
                <p className="text-lg font-semibold text-foreground">{resumo.invalidas}</p>
              </div>
            </div>

            {problemas.length > 0 && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs">
                <p className="mb-1 font-medium text-foreground">Linhas que não entram ({problemas.length})</p>
                <ul className="space-y-0.5 text-foreground-secondary">
                  {problemas.slice(0, PROBLEMAS_VISIVEIS).map((p) => (
                    <li key={`${p.linha}-${p.telefone}`}>Linha {p.linha} — {p.telefone}: {p.problema}</li>
                  ))}
                  {problemas.length > PROBLEMAS_VISIVEIS && (
                    <li>… e mais {problemas.length - PROBLEMAS_VISIVEIS}</li>
                  )}
                </ul>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="import-reason">Motivo da supressão</Label>
              <Select value={motivoEscolhido?.code ?? ''} onValueChange={setReasonCode}>
                <SelectTrigger id="import-reason" aria-label="Motivo da supressão">
                  <SelectValue placeholder="Escolha o motivo" />
                </SelectTrigger>
                <SelectContent>
                  {reasons.map((r) => (
                    <SelectItem key={r.code} value={r.code}>{r.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-2xs text-foreground-tertiary">
                Vale para todas as linhas do arquivo. Quem reabrir a linha depois pode corrigir o motivo individualmente.
              </p>
            </div>
          </div>
        )}

        {resultado && (
          <div className="flex items-start gap-2 rounded-lg border border-dash-green/30 bg-dash-green/10 p-3 text-xs">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-dash-green" />
            <div>
              <p className="font-medium text-foreground">{resultado.inseridos} contato(s) adicionado(s) à lista de supressão.</p>
              {resultado.falhas > 0 && (
                <p className="text-foreground-secondary">{resultado.falhas} linha(s) não entraram — já estavam na lista ou o telefone é inválido.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </TalkXDialogShell>
  );
}
