import io

p = 'src/components/team-chat/__tests__/TeamMessageItem.status.test.tsx'
s = io.open(p, encoding='utf-8').read()

# 1) cabecalho: documenta o estado 'falha' coberto agora
head_anchor = u" *  - mensagem de outro -> nenhum tick (n\u00e3o polui a conversa)."
assert s.count(head_anchor) == 1
head_new = (
    u" *  - falha    -> \u00edcone de alerta (lucide-alert-circle) + nome acess\u00edvel\n"
    u" *                \"Falha no envio\" na cor do texto do bal\u00e3o pr\u00f3prio;\n"
    + head_anchor
)
s = s.replace(head_anchor, head_new)

# 2) teste do estado failed, antes do teste da mensagem apagada
anchor = u"  it('mensagem apagada n\u00e3o mostra tick', () => {"
assert s.count(anchor) == 1

L = []
L.append(u"  it('falha no envio: \u00edcone de alerta, nome \"Falha no envio\" e a cor aplicada', () => {")
L.append(u"    const { container } = renderItem({ status: 'failed' });")
L.append(u"    const el = screen.getByRole('img', { name: 'Falha no envio' });")
L.append(u"    // Filho DIRETO do wrapper: \u00e9 o que faz o seletor '[&>svg]' da cor alcan\u00e7ar o")
L.append(u"    // \u00edcone (com o MessageStatus antigo o svg vinha aninhado e n\u00e3o era pintado).")
L.append(u"    expect(el.querySelector(':scope > svg.lucide-alert-circle')).toBeTruthy();")
L.append(u"    expect(el.getAttribute('title')).toBe('Falha no envio');")
L.append(u"    // A cor sai do DOM REAL e o token \u00e9 conferido em tokens.css: classe in\u00f3cua,")
L.append(u"    // apontando para token inexistente, \u00e9 recusa conhecida.")
L.append(u"    const colorClass = [...el.classList].find((c) => c.includes('text-'));")
L.append(u"    expect(colorClass).toBeTruthy();")
L.append(u"    expect(colorClass).toContain('text-primary-foreground');")
L.append(u"    expect(colorClass).not.toContain('text-info');")
L.append(u"    const token = `--${(colorClass as string).replace(/.*text-/, '')}`;")
L.append(u"    const css = readFileSync(resolve(__dirname, '../../../styles/tokens.css'), 'utf8');")
L.append(u"    expect(css).toMatch(new RegExp(`${token}:\\\\s*\\\\d`));")
L.append(u"    // N\u00e3o \u00e9 estado de sucesso: nenhum tra\u00e7o de enviado/entregue na tela.")
L.append(u"    expect(container.querySelectorAll('svg.lucide-check, svg.lucide-check-check')).toHaveLength(0);")
L.append(u"  });")
L.append(u"")
test = u"\n".join(L) + u"\n"
s = s.replace(anchor, test + anchor)

io.open(p, 'w', encoding='utf-8').write(s)
print('ok')
