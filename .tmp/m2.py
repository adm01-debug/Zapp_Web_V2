import io
p='src/components/team-chat/TeamMessageItem.tsx'
s=io.open(p,encoding='utf-8').read()
old="                                : '[&>svg]:text-primary-foreground',"
new="                                : '[&>svg]:text-info',"
assert s.count(old)==1
io.open(p,'w',encoding='utf-8').write(s.replace(old,new))
