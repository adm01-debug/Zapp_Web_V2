import { forwardRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Globe, Check } from 'lucide-react';
import { useLanguage } from '@/i18n';
import { useUserSettings } from '@/hooks/system/useUserSettings';

/** O banco guarda o código localizado (`pt-BR|en-US|es`); o i18n só conhece a base. */
const CODIGO_DO_BANCO: Readonly<Record<string, string>> = {
  pt: 'pt-BR',
  en: 'en-US',
  es: 'es',
};

export const LanguageSelector = forwardRef<HTMLDivElement>((_, ref) => {
  const { t } = useTranslation();
  const { currentLanguage, languages } = useLanguage();
  // L-16: trocar o idioma aqui antes só valia até o reload — o banco repunha o valor
  // antigo. `persistirIdioma` aplica na interface e grava a preferência do usuário.
  const { persistirIdioma } = useUserSettings();

  const currentLang = languages.find(l => l.code === currentLanguage);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="gap-2">
          <Globe className="h-4 w-4" />
          <span>{currentLang?.flag}</span>
          <span className="hidden sm:inline">{currentLang?.name}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {languages.map((lang) => (
          <DropdownMenuItem
            key={lang.code}
            onClick={() => { void persistirIdioma(CODIGO_DO_BANCO[lang.code] ?? lang.code); }}
            className="gap-2"
          >
            <span>{lang.flag}</span>
            <span>{lang.name}</span>
            {currentLanguage === lang.code && (
              <Check className="h-4 w-4 ml-auto" />
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
});

LanguageSelector.displayName = 'LanguageSelector';
