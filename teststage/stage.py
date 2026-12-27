import pathlib, json, os, shutil, sys, subprocess
from pathlib import Path
sys.path.insert(0,'scripts')
from print_maths import print_copy, two_up
base=Path('teststage'); d=base/'dist'
for p in Path('dist').glob('*'):
 if p.is_file():shutil.copy(p,d/p.name) if d.exists() else (d.mkdir(),shutil.copy(p,d/p.name))
for x in ('assets','data'):
 if not (d/x).exists():(d/x).symlink_to(Path('dist',x).resolve())
for x in ('assets/extra-papers',):(d/x).mkdir(parents=True,exist_ok=True)
files={}
for p in (d/'assets/past-papers').glob('p3-jun-2025-a.pdf'):
 t=p.name.split('-');key=t[0].upper()+'-'+t[2].split('.')[0]+('-6-A' if t[1]=='jun' else '-1-base')
 info=files[key]={'printPdf':'assets/extra-papers/'+key+'-print-v2.pdf'}
 print_copy(p,d/info['printPdf'],regional=key.endswith('A'),info=info)
src=Path('scripts/prepare-interface.mjs').read_text()
def raw(key):
 return json.loads((d/'data'/f'{key}.json').read_text())
payload=json.dumps(dict(original=raw('paper-archive'),extra=raw('extra-papers'),recent=raw('archive-supplement'),provisional=raw('provisional-papers'),files=files))
for page in ['analysis','extra-papers']:
 f=d/(page+'.html')
 f.write_text(f.read_text().replace('<!--MATH_ARCHIVE-->','<script id="math-archive" type="application/json">'+payload+'</script>'))
(d/'data/extra-downloads.json').write_text(json.dumps(files))
src=src[:src.index('import {applyClassification}')]+src[src.index('const source='):src.index('const bank=')]+src[src.index('for(const page of'):src.index("console.log('Prepared mobile")]
(base/'stage.mjs').write_text(src)
subprocess.run(['node','stage.mjs'],cwd=base,check=True)
shutil.copy('server.mjs',base)
