import re
orig = open('supabase/migrations/20260905070000_ingest_lock_feature_flags_audit_rate_limit_cleanup.sql').read()
nova = open('supabase/migrations/20261014160000_ingest_inbound_message_reabre_conversa.sql').read()
for tag, t in (('orig', orig), ('nova', nova)):
    for m in re.finditer(r"regexp_replace\([^;]{0,70}", t):
        print(tag, repr(m.group(0)))
print('rollback linha 4 tem \\\\D duplo?', '\\\\D' in nova.splitlines()[3])
print('corpo novo linha 31:', repr(nova.splitlines()[30][:70]))