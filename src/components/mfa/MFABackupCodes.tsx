import { useState } from 'react';
import { BASE36_MAIUSCULO, secureRandomChars } from '../../lib/secureRandom';
import { motion } from 'framer-motion';
import { Shield, Copy, Check, Download, RefreshCw, AlertTriangle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';
import { downloadFileWithPermission } from '@/lib/downloadFile';
import { copiarTexto } from '@/lib/clipboard';

interface MFABackupCodesProps {
  codes?: string[];
  onRegenerate?: () => void;
  onClose?: () => void;
  /** L-39: gerando/erro vêm de quem fala com o servidor (useBackupCodes). */
  carregando?: boolean;
  erro?: string | null;
}

/**
 * Codigos de backup de MFA — a ultima credencial de recuperacao da conta.
 *
 * Aqui `Math.random()` nao era enfeite: PRNG previsivel torna os codigos
 * adivinhaveis a partir de saidas observadas, e o Sonar classifica isso como
 * vulnerabilidade (typescript:S2245). A fonte passa a ser criptografica
 * (`secureRandomChars`, que sorteia por `crypto.getRandomValues`).
 *
 * O FORMATO fica intocado porque quem valida o codigo depois depende dele: duas
 * partes de 4 caracteres do alfabeto base36 MAIUSCULO separadas por '-'
 * (`XXXX-XXXX`). `toString(36).substring(2, 6)` podia devolver menos de 4
 * caracteres em casos raros (string curta); `secureRandomChars(4, ...)` devolve
 * sempre 4 — mais consistente, nunca menos.
 *
 * L-39: estes codigos passam a ser os MESMOS gravados no servidor (hash bcrypt
 * em `mfa_backup_codes`). O `generateBackupCodes` local continua existindo como
 * ultimo recurso de exibicao quando nenhum codigo chega por prop — a fonte real
 * e o `useBackupCodes`, e o fallback nao pode ser confundido com persistencia.
 */
function generateBackupCodes(count: number = 10): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const part1 = secureRandomChars(4, BASE36_MAIUSCULO);
    const part2 = secureRandomChars(4, BASE36_MAIUSCULO);
    codes.push(`${part1}-${part2}`);
  }
  return codes;
}

export function MFABackupCodes({
  codes: initialCodes,
  onRegenerate,
  onClose,
  carregando = false,
  erro = null,
}: MFABackupCodesProps) {
  const [codes] = useState<string[]>(initialCodes || generateBackupCodes());
  const [copied, setCopied] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  const handleCopyAll = () => {
    if (codes.length === 0) return;
    void copiarTexto(codes.join('\n')).then((ok) => {
      if (!ok) return;
      setCopied(true);
      toast.success('Códigos copiados!');
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleDownload = () => {
    const content = [
      '=== CÓDIGOS DE BACKUP - ZAPP Web ===',
      `Gerados em: ${new Date().toLocaleString('pt-BR')}`,
      '',
      'ATENÇÃO: Guarde estes códigos em um local seguro.',
      'Cada código pode ser usado apenas UMA vez.',
      '',
      ...codes.map((code, i) => `${String(i + 1).padStart(2, '0')}. ${code}`),
      '',
      '==========================================',
    ].join('\n');

    // Y29 / SEC-SAIDAS_DE_INFORMACAO-01 — EXCEÇÃO DECLARADA: estes códigos são
    // do PRÓPRIO usuário logado (última credencial de recuperação da conta
    // dele), não dado de terceiro. O gate `profiles.can_download` não se aplica
    // e o comportamento de sempre (baixar) fica explícito: o arquivo sai pela
    // mesma porta única, com `allowWithoutPermission` e o motivo declarado.
    downloadFileWithPermission(
      new Blob([content], { type: 'text/plain' }),
      'backup-codes-crm.txt',
      {
        canDownload: false,
        allowWithoutPermission: true,
        reason: 'códigos de backup MFA do próprio usuário autenticado',
      },
    );
    toast.success('Arquivo baixado!');
  };

  return (
    <Card className="w-full max-w-md mx-auto">
      <CardHeader className="text-center">
        <div className="mx-auto mb-4 w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center">
          <Shield className="w-6 h-6 text-primary" />
        </div>
        <CardTitle>Códigos de Backup</CardTitle>
        <CardDescription>
          Salve estes códigos em um local seguro. Cada código só pode ser usado uma vez.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {carregando ? (
          <div
            role="status"
            className="bg-muted/50 rounded-lg p-6 flex flex-col items-center gap-2"
          >
            <Loader2 className="w-5 h-5 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Gerando seus códigos de backup...</p>
          </div>
        ) : erro ? (
          <p role="alert" className="text-sm text-destructive text-center">
            {erro}
          </p>
        ) : codes.length === 0 ? (
          <p role="status" className="text-sm text-muted-foreground text-center">
            Nenhum código de backup gerado ainda.
          </p>
        ) : (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="bg-muted/50 rounded-lg p-4"
            data-testid="mfa-backup-codes-grid"
          >
            <div className="grid grid-cols-2 gap-2">
              {codes.map((code, i) => (
                <div
                  key={i}
                  className="font-mono text-sm px-3 py-1.5 bg-background rounded border text-center"
                >
                  {code}
                </div>
              ))}
            </div>
          </motion.div>
        )}

        <div className="flex items-start gap-2 p-3 bg-destructive/10 rounded-lg">
          <AlertTriangle className="w-4 h-4 text-destructive mt-0.5 shrink-0" />
          <p className="text-xs text-destructive">
            Se perder o acesso ao app autenticador, estes códigos serão a única forma de recuperar sua conta.
          </p>
        </div>

        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={handleCopyAll}>
            {copied ? <Check className="w-4 h-4 mr-2" /> : <Copy className="w-4 h-4 mr-2" />}
            Copiar
          </Button>
          <Button variant="outline" className="flex-1" onClick={handleDownload}>
            <Download className="w-4 h-4 mr-2" />
            Baixar
          </Button>
        </div>

        {onRegenerate && (
          <Button variant="ghost" className="w-full text-muted-foreground" onClick={onRegenerate}>
            <RefreshCw className="w-4 h-4 mr-2" />
            Regenerar Códigos
          </Button>
        )}

        {!confirmed ? (
          <Button className="w-full" onClick={() => setConfirmed(true)}>
            Salvei meus códigos
          </Button>
        ) : (
          <Button className="w-full" onClick={onClose}>
            Concluir
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
