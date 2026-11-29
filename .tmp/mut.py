import io, sys
F = 'src/components/tasks/shared/TasksKpiStrip.tsx'
M = {
 'aria': ("        // Sem `pressed`: naviga para o Quadro, não alterna recorte nenhum.\n        onClick: onOpenBoard,",
          "        pressed: false,\n        onClick: onOpenBoard,"),
 'reduz': ("if (!montou.current || !animar || reduceMotion) {",
           "if (!montou.current || !animar) {"),
 'mola': ("return animar && !reduceMotion ? texto : formatar(valor);",
          "return formatar(valor);"),
 'redret': ("return animar && !reduceMotion ? texto : formatar(valor);",
            "return animar ? texto : formatar(valor);"),
}
which = sys.argv[1]
old, new = M[which]
s = io.open(F, encoding='utf-8').read()
assert s.count(old) == 1, (which, s.count(old))
io.open(F, 'w', encoding='utf-8').write(s.replace(old, new))
print('mutacao aplicada:', which)
