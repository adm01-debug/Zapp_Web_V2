import fs from 'node:fs'

let s = fs.readFileSync('src/integrations/supabase/types.ts', 'utf8')
const before = s

function rep(name, needle, replacement) {
  const n = s.split(needle).length - 1
  if (n !== 1) throw new Error(`${name}: ocorrencias=${n}`)
  s = s.replace(needle, replacement)
  console.log('ok', name)
}

// A) tabela ai_conversation_tags (bloco inteiro)
rep('tabela ai_conversation_tags', `      ai_conversation_tags: {
        Row: {
          confidence: number | null
          contact_id: string
          created_at: string | null
          id: string
          source: string | null
          tag_name: string
        }
        Insert: {
          confidence?: number | null
          contact_id: string
          created_at?: string | null
          id?: string
          source?: string | null
          tag_name: string
        }
        Update: {
          confidence?: number | null
          contact_id?: string
          created_at?: string | null
          id?: string
          source?: string | null
          tag_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_conversation_tags_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
`, '')

// B) contacts Row.tags (so a linha da coluna)
rep('contacts Row.tags',
  `          tags: string[] | null
          updated_at: string
          whatsapp_connection_id: string | null
        }
        Insert: {`,
  `          updated_at: string
          whatsapp_connection_id: string | null
        }
        Insert: {`)

// C) contacts Insert.tags
rep('contacts Insert.tags',
  `          tags?: string[] | null
          updated_at?: string
          whatsapp_connection_id?: string | null
        }
        Update: {`,
  `          updated_at?: string
          whatsapp_connection_id?: string | null
        }
        Update: {`)

// D) contacts Update.tags
rep('contacts Update.tags',
  `          tags?: string[] | null
          updated_at?: string
          whatsapp_connection_id?: string | null
        }
        Relationships: [`,
  `          updated_at?: string
          whatsapp_connection_id?: string | null
        }
        Relationships: [`)

// E) RPCs de etiqueta (blocos inteiros)
rep('add_wa_tag_if_not_exists', `      add_wa_tag_if_not_exists: {
        Args: { p_contact_id: string; p_prefix: string; p_tag: string }
        Returns: undefined
      }
`, '')
rep('remove_wa_label_from_all_contacts', `      remove_wa_label_from_all_contacts: {
        Args: { p_label_prefix: string }
        Returns: undefined
      }
`, '')
rep('remove_wa_tag_by_prefix', `      remove_wa_tag_by_prefix: {
        Args: { p_contact_id: string; p_prefix: string }
        Returns: undefined
      }
`, '')
rep('rename_wa_label_on_all_contacts', `      rename_wa_label_on_all_contacts: {
        Args: { p_label_prefix: string; p_new_tag: string }
        Returns: undefined
      }
`, '')
rep('replace_ai_conversation_tags', `      replace_ai_conversation_tags: {
        Args: { p_contact_id: string; p_tags: Json }
        Returns: Json
      }
`, '')
rep('talkx_segment_tags', `      talkx_segment_tags: { Args: { p_segment: string }; Returns: Json }
`, '')

// F) search_contacts: so o parametro tag_filter e a coluna tags do retorno
rep('search_contacts Args.tag_filter',
  `          sort_field?: string
          tag_filter?: string
        }`,
  `          sort_field?: string
        }`)
rep('search_contacts Returns.tags',
  `          surname: string
          tags: string[]
          total_count: number`,
  `          surname: string
          total_count: number`)

// G) tabela nova criada pela migration (a regeneracao a incluiria)
rep('tabela arquivo_contacts_tags_20261012', `      audio_meme_favorites: {`, `      arquivo_contacts_tags_20261012: {
        Row: {
          arquivado_em: string
          contact_id: string
          tags: string[]
        }
        Insert: {
          arquivado_em?: string
          contact_id: string
          tags: string[]
        }
        Update: {
          arquivado_em?: string
          contact_id?: string
          tags?: string[]
        }
        Relationships: []
      }
      audio_meme_favorites: {`)

if (s === before) throw new Error('nada mudou')
fs.writeFileSync('src/integrations/supabase/types.ts', s)
console.log('linhas', before.split('\n').length, '->', s.split('\n').length)
