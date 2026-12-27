import pathlib, json, sys, subprocess, tempfile
sys.path.insert(0,'scripts')
from print_maths import *
with tempfile.TemporaryDirectory() as d:
 for unit,rows in json.loads(pathlib.Path('dist/data/provisional-papers.json').read_text()).items():
  for r in rows:
   file=pathlib.Path(d)/(unit+r['paper']+'.pdf')
   result=subprocess.run(['curl','-fsSL','--max-time','25','--retry','1',r['qp'],'-o',str(file)])
   if result.returncode:continue
   try:
    info={}
    with fitz.open(file) as doc:
     print(file.name,len(doc),'pages',[(i+1,page_contents(p)[0][:24]) for i,p in enumerate(doc) if i>0])
    print_copy(file,file.with_suffix('.out.pdf'),regional=bool(r['paper']),info=info,watermarked=True)
    print(info)
   except Exception as e:print(file.name, str(e)[:140])
   if file.name=='P3.pdf':
    with fitz.open(file) as doc:
     for page in [doc[2],doc[6],doc[-1]]:
      print('Check margins',page.number,only_rules(page,fitz.Rect(66,90,508,728)),[list(map(int,x['bbox'])) for x in page.get_image_info()],str(page_contents(page)[0])[:150],page.get_image_info().__len__(),len(page.get_drawings()),[list(map(int,p['rect'])) for p in page.get_drawings()[:6]])
