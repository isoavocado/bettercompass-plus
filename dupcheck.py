import re,glob,collections,sys
names=collections.defaultdict(list)
for f in sorted(glob.glob('content/*.js')):
    src=open(f,encoding='utf-8').read()
    for m in re.finditer(r'^(?:async\s+)?(?:function\*?\s+([A-Za-z_$][\w$]*)|(?:const|let|var|class)\s+([A-Za-z_$][\w$]*))',src,re.M):
        names[m.group(1) or m.group(2)].append(f.split('/')[-1])
dups={n:fs for n,fs in names.items() if len(fs)>1}
print('DUPLICATE GLOBALS:',dups if dups else 'none'); sys.exit(1 if dups else 0)
