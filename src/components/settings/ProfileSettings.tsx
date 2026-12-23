import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { AlertCircle, Loader2, Save } from 'lucide-react';
import { useOwnProfile, useSecureProfileUpdate, type OwnProfile } from '@/hooks/auth/useSecureProfile';

/**
 * "Meu perfil" — o usuário edita os próprios dados.
 *
 * A RPC `update_own_profile` (SECURITY DEFINER, escopada a `auth.uid()`, só 5 campos)
 * e o hook `useSecureProfileUpdate` já existiam e tinham teste, mas nenhuma tela os
 * chamava: quem não é admin não conseguia corrigir o próprio nome, telefone ou
 * aniversário em lugar nenhum do produto — só um admin, pela tela de Administração.
 * Esta é a entrada que faltava.
 *
 * Foto fica em Aparência (`AvatarUpload`) e e-mail de login só muda pelo fluxo do Auth,
 * por isso nenhum dos dois aparece aqui.
 */

interface Rascunho {
  name: string;
  phone: string;
  birthday: string;
  signature: string;
}

/**
 * Valores do perfil como o formulário os mostra. Enquanto ninguém digitou, o campo é
 * derivado direto do perfil carregado — sem efeito copiando o perfil para o estado,
 * que piscaria o valor antigo numa primeira pintura.
 */
function doPerfil(profile: OwnProfile): Rascunho {
  return {
    name: profile.name ?? '',
    phone: profile.phone ?? '',
    birthday: profile.birthday ?? '',
    signature: profile.signature ?? '',
  };
}

export function ProfileSettings() {
  const { data: profile, isLoading, isError } = useOwnProfile();
  const { mutate: salvar, isPending } = useSecureProfileUpdate();
  const [draft, setDraft] = useState<Rascunho | null>(null);

  if (isLoading) {
    return (
      <Card>
        <CardContent className="pt-6 text-sm text-muted-foreground">Carregando seu perfil...</CardContent>
      </Card>
    );
  }

  if (isError || !profile) {
    return (
      <Card>
        <CardContent className="pt-6">
          <p data-testid="perfil-erro" className="flex items-center gap-2 text-sm text-destructive">
            <AlertCircle className="w-4 h-4" /> Não foi possível carregar seu perfil.
          </p>
        </CardContent>
      </Card>
    );
  }

  const original = doPerfil(profile);
  const atual = draft ?? original;
  // `profiles.name` é NOT NULL e a RPC trata string vazia como "manter": salvar com o
  // nome em branco não apagaria nada, só enganaria quem clicou. Melhor barrar o botão.
  const nomeVazio = atual.name.trim() === '';
  const semMudanca =
    atual.name === original.name &&
    atual.phone === original.phone &&
    atual.birthday === original.birthday &&
    atual.signature === original.signature;

  const handleSalvar = () => {
    if (nomeVazio || semMudanca) return;
    salvar({
      display_name: atual.name.trim(),
      phone: atual.phone.trim(),
      birthday: atual.birthday,
      signature: atual.signature.trim(),
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Meu perfil</CardTitle>
        <CardDescription>
          Seus dados pessoais. A foto fica em Aparência e o e-mail de login só muda pelo próprio e-mail de
          confirmação.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="perfil-nome">Nome</Label>
          <Input
            id="perfil-nome"
            value={atual.name}
            onChange={(e) => setDraft({ ...atual, name: e.target.value })}
            placeholder="Como seu nome aparece para a equipe"
          />
          {nomeVazio && (
            <p className="text-xs text-destructive">O nome não pode ficar em branco.</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="perfil-telefone">Telefone</Label>
          <Input
            id="perfil-telefone"
            value={atual.phone}
            onChange={(e) => setDraft({ ...atual, phone: e.target.value })}
            placeholder="Ex: (11) 98888-7777"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="perfil-aniversario">Aniversário</Label>
          <Input
            id="perfil-aniversario"
            type="date"
            value={atual.birthday}
            onChange={(e) => setDraft({ ...atual, birthday: e.target.value })}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="perfil-assinatura">Assinatura nas mensagens</Label>
          <Input
            id="perfil-assinatura"
            value={atual.signature}
            onChange={(e) => setDraft({ ...atual, signature: e.target.value })}
            placeholder="Ex: João Silva - Suporte"
          />
        </div>

        <div className="flex items-center gap-3">
          <Button type="button" onClick={handleSalvar} disabled={isPending || nomeVazio || semMudanca}>
            {isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {isPending ? 'Salvando...' : 'Salvar'}
          </Button>
          {semMudanca && !nomeVazio && (
            <span className="text-xs text-muted-foreground">Nada mudou ainda.</span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
