import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AlertCircle, Loader2, Save } from 'lucide-react';
import { useSecureProfileUpdate } from '@/hooks/auth/useSecureProfile';
import { calendarDayKey } from '@/lib/localDay';
import type { Profile } from '@/types';

/**
 * "Meus dados": a autoedição do próprio perfil pela RPC `update_own_profile`. Só entram os
 * campos que alguém lê de verdade hoje — `name` (aparece no produto inteiro) e `birthday`
 * (os colegas veem no Chat de Equipe, via `get_team_birthdays`). `phone` e `signature` a RPC
 * grava, mas nada vivo lê; `avatar_url` continua com o `AvatarUpload`, que grava direto na
 * tabela — mandar os dois pelo mesmo salvar criaria dois caminhos de escrita para a foto.
 */
function FormularioMeusDados({ profile, aoSalvar }: { profile: Profile; aoSalvar: () => void | Promise<void> }) {
  const nomeSalvo = profile.name ?? '';
  // `birthday` é coluna `date`; `calendarDayKey` lê o dia sem deslocar pelo fuso, que é o
  // formato que o <input type="date"> usa.
  const aniversarioSalvo = calendarDayKey(profile.birthday) ?? '';
  const [nome, setNome] = useState(nomeSalvo);
  const [aniversario, setAniversario] = useState(aniversarioSalvo);
  const { mutate, isPending } = useSecureProfileUpdate();
  const idNome = useId();
  const idAniversario = useId();

  const nomeLimpo = nome.trim();
  const nomeVazio = nomeLimpo === '';
  /**
   * A RPC grava `birthday = COALESCE(NULLIF(p_birthday,'')::date, birthday)`: apagar a data
   * não tem efeito no banco. A tela não promete o que não acontece — bloqueia o salvar e diz
   * por quê, em vez de fingir que removeu.
   */
  const tentouApagarAniversario = aniversarioSalvo !== '' && aniversario === '';
  const nomeMudou = nomeLimpo !== nomeSalvo;
  const aniversarioMudou = aniversario !== aniversarioSalvo;
  const alterou = nomeMudou || aniversarioMudou;
  const impedimento = nomeVazio
    ? 'O nome de exibição não pode ficar vazio.'
    : tentouApagarAniversario
      ? 'O aniversário não pode ser apagado por aqui; escolha uma data.'
      : null;

  const salvar = () => {
    mutate(
      {
        ...(nomeMudou ? { display_name: nomeLimpo } : {}),
        ...(aniversarioMudou && aniversario !== '' ? { birthday: aniversario } : {}),
      },
      // O perfil em vigor mora no contexto do `useAuth`; só `refreshProfile` o repõe na tela.
      { onSuccess: () => void aoSalvar() },
    );
  };

  return (
    <>
      <div className="space-y-2">
        <Label htmlFor={idNome}>Nome de exibição</Label>
        <p className="text-sm text-muted-foreground">É o nome que seus colegas e as telas do produto mostram</p>
        <Input
          id={idNome}
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          disabled={isPending}
          autoComplete="name"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor={idAniversario}>Aniversário</Label>
        <p className="text-sm text-muted-foreground">Opcional — seus colegas veem no Chat de Equipe</p>
        <Input
          id={idAniversario}
          type="date"
          value={aniversario}
          onChange={(e) => setAniversario(e.target.value)}
          disabled={isPending}
        />
      </div>

      <div className="space-y-2">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
          <Button
            onClick={salvar}
            disabled={!alterou || impedimento !== null || isPending}
            className="gap-2"
            aria-label="Salvar meus dados"
          >
            {isPending
              ? <><Loader2 className="w-4 h-4 motion-safe:animate-spin" /> Salvando...</>
              : <><Save className="w-4 h-4" /> Salvar meus dados</>}
          </Button>
        </div>
        {impedimento && (
          <p role="alert" data-testid="meus-dados-erro" className="flex items-center gap-2 text-sm text-destructive">
            <AlertCircle className="w-4 h-4" /> {impedimento}
          </p>
        )}
      </div>
    </>
  );
}

/** O perfil e o  vem do  do pai: o componente segue testavel sem provider. */
export function ProfileDataSettings({ profile, refreshProfile }: { profile: Profile | null; refreshProfile: () => void | Promise<void> }) {
  if (!profile) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="w-4 h-4 motion-safe:animate-spin" /> Carregando seus dados...
      </p>
    );
  }

  // A chave remonta o formulário quando a identidade muda (troca de usuário); a mesma
  // identidade mantém o que o usuário já digitou.
  return <FormularioMeusDados key={profile.user_id} profile={profile} aoSalvar={refreshProfile} />;
}
