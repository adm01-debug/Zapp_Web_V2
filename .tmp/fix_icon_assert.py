import io

p = 'src/components/team-chat/__tests__/TeamMessageItem.status.test.tsx'
s = io.open(p, encoding='utf-8').read()

# a) cabecalho: nome REAL da classe renderizada (AlertCircle e alias de CircleAlert na lucide 0.577)
old_head = u" *  - falha    -> \u00edcone de alerta (lucide-alert-circle) + nome acess\u00edvel"
new_head = u" *  - falha    -> \u00edcone de alerta (lucide-circle-alert, alias Lucide de\n *                AlertCircle) + nome acess\u00edvel"
assert s.count(old_head) == 1, 'ancora do cabecalho'
s = s.replace(old_head, new_head)

# b) a assertiva do icone usa a classe que o lucide-react 0.577 realmente aplica
old_assert = (
    u"    // Filho DIRETO do wrapper: \u00e9 o que faz o seletor '[&>svg]' da cor alcan\u00e7ar o\n"
    u"    // \u00edcone (com o MessageStatus antigo o svg vinha aninhado e n\u00e3o era pintado).\n"
    u"    expect(el.querySelector(':scope > svg.lucide-alert-circle')).toBeTruthy();"
)
new_assert = (
    u"    // Filho DIRETO do wrapper: \u00e9 o que faz o seletor '[&>svg]' da cor alcan\u00e7ar o\n"
    u"    // \u00edcone (com o MessageStatus antigo o svg vinha aninhado e n\u00e3o era pintado).\n"
    u"    // O import \u00e9 `AlertCircle`, que na lucide-react 0.577 \u00e9 o alias de\n"
    u"    // `CircleAlert`: a classe que chega ao DOM \u00e9 `lucide-circle-alert`.\n"
    u"    expect(el.querySelector(':scope > svg.lucide-circle-alert')).toBeTruthy();"
)
assert s.count(old_assert) == 1, 'ancora da assertiva'
s = s.replace(old_assert, new_assert)

io.open(p, 'w', encoding='utf-8').write(s)
print('ok')
