import hashlib, collections, tempfile, runpy, sys, pathlib, json, concurrent.futures, fitz
from pathlib import Path
sys.path.insert(0,'scripts')
from print_maths import two_up
lib=runpy.run_path('scripts/build-extra-practice.py')
download=lib['download']
targets={"esl-2023-10-22":[4],"esl-2022-10-21":[4],"esl-2022-6-21":[4],"cambridge-maths-2019-10-11":[1],"cambridge-maths-2019-10-12":[1],"cambridge-maths-2019-10-13":[1],"cambridge-maths-2019-10-31":[1],"cambridge-maths-2019-10-32":[1],"cambridge-maths-2019-10-33":[1],"cambridge-maths-2019-10-41":[1],"cambridge-maths-2019-10-42":[1],"cambridge-maths-2019-10-43":[1],"cambridge-maths-2019-10-51":[1],"cambridge-maths-2019-10-52":[1],"cambridge-maths-2019-10-53":[1],"cambridge-maths-2019-10-61":[1],"cambridge-maths-2019-10-62":[1],"cambridge-maths-2019-10-63":[1],"cambridge-maths-2019-10-72":[1],"cambridge-maths-2019-10-73":[1],"cambridge-maths-2019-6-11":[1],"cambridge-maths-2019-6-12":[1],"cambridge-maths-2019-6-13":[1],"cambridge-maths-2019-6-41":[1],"cambridge-maths-2019-6-42":[1],"cambridge-maths-2019-6-43":[1],"cambridge-maths-2019-6-51":[1],"cambridge-maths-2019-6-52":[1],"cambridge-maths-2019-6-53":[1],"cambridge-maths-2019-6-61":[1],"cambridge-maths-2019-6-62":[1],"cambridge-maths-2019-6-63":[1],"cambridge-maths-2019-3-12":[1],"cambridge-maths-2019-3-42":[1],"cambridge-maths-2019-3-52":[1],"cambridge-maths-2019-3-62":[1],"biology-2024-6-41":[10],"biology-2023-10-51":[8],"biology-2023-10-53":[8],"biology-2023-10-61":[10],"biology-2023-10-63":[10],"biology-2023-6-31":[6],"biology-2023-3-62":[10],"biology-2022-10-42":[8],"biology-2022-6-31":[14],"biology-2022-6-61":[8],"biology-2021-6-51":[11],"biology-2021-6-61":[11],"biology-2020-10-52":[6,7],"biology-2020-10-62":[8,9],"biology-2020-6-31":[5],"biology-2020-6-51":[7],"biology-2020-6-61":[9],"biology-2019-10-42":[7],"biology-2019-10-51":[11],"biology-2019-6-31":[16,18],"biology-2019-6-33":[8],"biology-2019-6-41":[18],"biology-2019-6-53":[5],"biology-2019-6-63":[7],"biology-2019-3-32":[18]}
catalog={}
for src in ('extra-papers','ial-papers','archive-supplement'):
 for key,rows in json.loads(Path('dist/data/'+src+'.json').read_text()).items():
  for entry in rows:catalog[f"{key}-{entry['year']}-{entry['month']}-{entry['paper'] or 'base'}"]=entry['qp']
def check(a,b,k):
 j=k//2
 side=k%2
 wrappers=b[j].get_xobjects()
 top=next(row for row in wrappers if row[1]=='fzFrm'+str(side) and row[2]==0)
 form=next(row for row in wrappers if row[1]=='fullpage' and row[2]==top[0])
 assert b.xref_stream(form[0])==a[k].read_contents(),('page instructions',k)
 x0,y0,x1,y1=top[3]
 assert 10.9+side*416<=x0<x1<=415.1+side*416 and 9.9<=y0<y1<=585.1,('margins',top)
 expected=collections.Counter((i['digest'],i['width'],i['height']) for i in a[k].get_image_info(hashes=True))
 received=collections.Counter((i['digest'],i['width'],i['height']) for i in b[j].get_image_info(hashes=True) if (sum(i['bbox'][::2])/2>421)==bool(side))
 def resources(document,page):
  parts=set()
  for image in page.get_images(full=True):
   for xref in image[:2]:
    if not xref:continue
    resource=document.xref_stream(xref)
    parts.add((hashlib.sha256(resource).digest(),image[2:5]))
  return parts
 originals=resources(a,a[k])
 rendered=resources(b,b[j])
 missing=originals-rendered
 assert not missing,('raw resources missing',k,len(originals),len(rendered),len(missing))
 assert sum(expected.values())==sum(received.values()),('image count',sum(expected.values()),sum(received.values()))
 if received!=expected:
  aa=a[k].get_image_info(hashes=True)
  bb=[r for r in b[j].get_image_info(hashes=True) if (sum(r['bbox'][::2])/2>421)==bool(side)]
  scale=(x1-x0)/a[k].rect.width
  offset=b[j].rect.height-y1
  diff=0
  for first,second in zip(aa,bb):
   points=first['bbox']
   expected_box=[v*scale+(offset if n%2 else x0) for n,v in enumerate(points)]
   diff=max(diff,max(abs(t-v) for t,v in zip(expected_box,second['bbox'])))
  print('CHECK PLACEMENT',stem,k+1,len(aa),len(originals),'max distance',round(diff,4),'pt',aa[0]['bbox'],bb[0]['bbox'])
  assert diff<2.1,('displaced image',stem,k)
 return sum(expected.values())
with tempfile.TemporaryDirectory() as tmp:
 cache=Path(tmp)
 with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
  source=list(pool.map(lambda k:download(cache,k+'-qp',catalog[k]),targets))
 count=photos=0
 for (stem,nums),path in zip(targets.items(),source):
  dst=cache/(stem+'-print.pdf')
  two_up(path,dst)
  with fitz.open(path) as a, fitz.open(dst) as b:
   for n in nums:
    try: photos+=check(a,b,n-1)
    except Exception as exc: print(stem,n,exc);raise
    count+=1
 print('PASS',count,'printed page streams, complete frames,',photos,'drawn images, all source image and mask bytes preserved across',len(targets),'papers')
