import re, difflib
OLD = 'supabase/migrations/20260905070000_ingest_lock_feature_flags_audit_rate_limit_cleanup.sql'
NEW = 'supabase/migrations/20261014160000_ingest_inbound_message_reabre_conversa.sql'

def corpo(path):
    t = open(path).read()
    j = t.rindex('$function$')
    i = t.rfind('$function$', 0, j)
    return t[i + len('$function$'):j]

a = re.sub(r'\s+', ' ', corpo(OLD)).strip()
b = re.sub(r'\s+', ' ', corpo(NEW)).strip()
print('corpos identicos?', a == b)
print('old: UPDATE public.messages x', a.lower().count('update public.messages'))
print('new: UPDATE public.messages x', b.lower().count('update public.messages'))
print('old: conversation_status x', a.count('conversation_status'))
print('new: conversation_status x', b.count('conversation_status'))
ta, tb = a.split(' '), b.split(' ')
for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, ta, tb).get_opcodes():
    if tag != 'equal':
        print(tag, '| ANTES:', ' '.join(ta[i1:i2])[:90], '| DEPOIS:', ' '.join(tb[j1:j2])[:700])