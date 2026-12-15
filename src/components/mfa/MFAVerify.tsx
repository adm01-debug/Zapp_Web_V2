import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { Shield, Loader2, KeyRound, ArrowLeft } from 'lucide-react';
import { useMFA } from '@/hooks/auth/useMFA';
import { consumirCodigoBackup, MENSAGEM_RECUSA } from '@/hooks/auth/useBackupCodes';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

interface MFAVerifyProps {
  onSuccess?: () => void;
  onCancel?: () => void;
  title?: string;
  description?: string;
}

export function MFAVerify({ 
  onSuccess, 
  onCancel,
  title = 'Verificação 2FA',
  description = 'Digite o código do seu app autenticador'
}: MFAVerifyProps) {
  const { verifyTOTP, factors, fetchFactors, loading } = useMFA();
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  // L-39 — quando o celular com o autenticador se perde, o codigo de backup e a
  // unica entrada. Antes disso o componente existia mas nao validava nada em
  // lugar nenhum: a conta ficava trancada para sempre.
  const [modoBackup, setModoBackup] = useState(false);
  const [backupCode, setBackupCode] = useState('');
  const backupRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (modoBackup) backupRef.current?.focus();
  }, [modoBackup]);

  const handleVerifyBackup = async () => {
    const codigo = backupCode.trim().toUpperCase();
    if (codigo.length < 8) return;
    setVerifying(true);
    setError('');
    try {
      const { ok } = await consumirCodigoBackup(codigo);
      if (!ok) {
        setError(MENSAGEM_RECUSA);
        setBackupCode('');
        return;
      }
      onSuccess?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível validar o código agora.');
      setBackupCode('');
    } finally {
      setVerifying(false);
    }
  };

  // fetchFactors passou a relançar (PH-07): sem o catch o erro virava promise
  // não tratada e a tela seguia dizendo "Nenhum fator MFA encontrado" — falta
  // de dado apresentada como dado.
  useEffect(() => {
    void fetchFactors().catch(() => {
      setError('Não foi possível carregar seus métodos de verificação. Tente novamente.');
    });
  }, [fetchFactors]);

  // Depois de uma tentativa recusada o campo volta a ficar habilitado; sem o
  // foco de volta a pessoa teria de clicar no input antes de digitar o próximo
  // código.
  useEffect(() => {
    if (error) inputRef.current?.focus();
  }, [error]);

  const handleVerify = async () => {
    if (code.length !== 6) return;

    setVerifying(true);
    setError('');

    try {
      // O código pode chegar (digitado, colado ou preenchido pelo gerenciador de
      // senhas) ANTES de `fetchFactors` responder: o input só fica bloqueado
      // enquanto `loading`, que nasce false. Sem resolver a lista aqui a tela
      // afirmava 'Nenhum fator MFA encontrado' — falta de dado apresentada como
      // dado — e, como a auto-verificação observa só `code`, nada tentava de novo
      // quando os fatores chegavam: a pessoa travava no login com 2FA.
      let disponiveis = factors;
      if (disponiveis.length === 0) {
        try {
          disponiveis = await fetchFactors();
        } catch {
          setError('Não foi possível carregar seus métodos de verificação. Tente novamente.');
          setCode('');
          return;
        }
      }

      const verifiedFactor = disponiveis.find(f => f.status === 'verified');
      if (!verifiedFactor) {
        // Limpa o campo: sem isso o código de 6 dígitos ficava parado na tela e a
        // auto-verificação (dep `[code]`) nunca disparava de novo.
        setError('Nenhum fator MFA encontrado');
        setCode('');
        return;
      }

      await verifyTOTP(verifiedFactor.id, code);
      onSuccess?.();
    } catch (err: unknown) {
      // O hook já traduz o erro do GoTrue para UMA mensagem pt-BR (distingue
      // 'muitas tentativas' de 'código inválido'); a tela mostra essa mensagem
      // em vez de rotular toda recusa como código inválido.
      setError(err instanceof Error ? err.message : 'Código inválido. Tente novamente.');
      setCode('');
    } finally {
      setVerifying(false);
    }
  };

  useEffect(() => {
    if (code.length === 6 && !verifying) {
      void handleVerify();
    }
  }, [code]);

  return (
    <Card className="w-full max-w-md mx-auto">
      <CardHeader className="text-center">
        <motion.div
          initial={{ scale: 0.9 }}
          animate={{ scale: 1 }}
          className="mx-auto mb-4 w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center"
        >
          <Shield className="w-6 h-6 text-primary" />
        </motion.div>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {modoBackup ? (
          <div className="space-y-2">
            <Label htmlFor="mfa-backup-code">Código de Backup</Label>
            <Input
              id="mfa-backup-code"
              ref={backupRef}
              type="text"
              autoComplete="one-time-code"
              maxLength={9}
              placeholder="XXXX-XXXX"
              value={backupCode}
              onChange={(e) => {
                setError('');
                setBackupCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 9));
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleVerifyBackup();
              }}
              className={`text-center text-xl tracking-widest font-mono ${error ? 'border-destructive' : ''}`}
              disabled={verifying}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'mfa-backup-code-error' : undefined}
            />
            {error && (
              <p id="mfa-backup-code-error" role="alert" className="text-sm text-destructive text-center">
                {error}
              </p>
            )}
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => {
                  setModoBackup(false);
                  setBackupCode('');
                  setError('');
                }}
                disabled={verifying}
              >
                <ArrowLeft className="w-4 h-4 mr-2" />
                Voltar
              </Button>
              <Button
                className="flex-1"
                onClick={handleVerifyBackup}
                disabled={backupCode.replace(/[^A-Z0-9]/g, '').length < 8 || verifying}
              >
                {verifying ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Verificando...
                  </>
                ) : (
                  'Usar código'
                )}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground text-center">
              Use um dos códigos de backup que você salvou. Cada um vale uma vez.
            </p>
          </div>
        ) : (
        <>
        <div className="space-y-2">
          <Label htmlFor="mfa-code">Código de Verificação</Label>
          <Input
            id="mfa-code"
            ref={inputRef}
            type="text"
            inputMode="numeric"
            maxLength={6}
            placeholder="000000"
            value={code}
            onChange={(e) => {
              setError('');
              setCode(e.target.value.replace(/\D/g, ''));
            }}
            className={`text-center text-2xl tracking-widest font-mono ${error ? 'border-destructive' : ''}`}
            disabled={verifying || loading}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'mfa-code-error' : undefined}
            autoFocus
          />
          {error && (
            <motion.p
              id="mfa-code-error"
              role="alert"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-sm text-destructive text-center"
            >
              {error}
            </motion.p>
          )}
        </div>

        <div className="flex gap-2">
          {onCancel && (
            <Button variant="outline" className="flex-1" onClick={onCancel}>
              Cancelar
            </Button>
          )}
          <Button 
            className="flex-1" 
            onClick={handleVerify}
            disabled={code.length !== 6 || verifying}
          >
            {verifying ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Verificando...
              </>
            ) : (
              'Verificar'
            )}
          </Button>
        </div>

        <p className="text-xs text-muted-foreground text-center">
          Abra seu app autenticador e digite o código de 6 dígitos
        </p>

        <Button
          variant="link"
          className="w-full text-xs"
          onClick={() => {
            setModoBackup(true);
            setCode('');
            setError('');
          }}
          data-testid="mfa-usar-codigo-backup"
        >
          <KeyRound className="w-3.5 h-3.5 mr-1" />
          Perdi o celular — usar um código de backup
        </Button>
        </>
        )}
      </CardContent>
    </Card>
  );
}
