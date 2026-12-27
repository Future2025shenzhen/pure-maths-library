from pathlib import Path
import json,sys,tempfile,runpy,collections,concurrent.futures
import fitz
sys.path.insert(0,'scripts')
lib=runpy.run_path('scripts/build-extra-practice.py')
from print_maths import build_print_copies, build_other_copies, UNITS
dist=Path('dist')
def read(name):return json.loads((dist/'data'/(name+'.json')).read_text())
catalog=read('extra-papers')
catalog.update(read('ial-papers'))
for k,rows in read('archive-supplement').items():catalog.setdefault(k,[]).extend(rows)
download=lib['download']
with tempfile.TemporaryDirectory() as tmp:
 cache=Path(tmp)
 (dist/'assets/extra-papers').mkdir(exist_ok=True, parents=True)
 jobs=[(k,r) for k,rows in catalog.items() for r in rows]
 def get(item):
  k,r=item
  stem=f"{k}-{r['year']}-{r['month']}-{r['paper'] or 'base'}"
  try:download(cache,stem+'-qp',r['qp'])
  except ValueError:print('Skipped',stem)
 with concurrent.futures.ThreadPoolExecutor(max_workers=20) as pool:
  list(pool.map(get,jobs))
 files={}
 build_print_copies(dist,cache,files,download)
 build_other_copies(dist,cache,files,catalog,3)
 regional=answer=pages=usual=0
 issues=[]
 for stem,r in files.items():
  with fitz.open(dist/r['printPdf']) as doc:
   assert len(doc)>0
   pages+=len(doc)
   if r.get('twoUp'):
    assert doc[0].rect.width>doc[0].rect.height
    continue
   if not r.get('workingPages'):
    usual+=1
    continue
   regional+=1
   answer+=r['workingPages']
   if len(doc) < r['workingPages']+1:issues.append(stem)
   if stem.split('-')[0] in UNITS:print('SPACE',stem,len(doc),r['workingPages'])
 assert not issues,issues
 print('VERIFIED',len(files),pages,regional,answer,usual,sum(a.stat().st_size for a in (dist/'assets/extra-papers').glob('*-print-v2.pdf'))//1024**2,'MiB')
 print('BY SUBJECT',collections.Counter(k.rsplit('-',3)[0] for k in files))
