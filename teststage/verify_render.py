import json, fitz,sys,concurrent.futures,collections
from pathlib import Path
from PIL import Image, ImageChops, ImageOps, ImageStat
def inspect(job):
    stem,src,dst,fields=job
    checked=0
    problems=[]
    with fitz.open(src) as original,fitz.open(dst) as copy:
        if fields.get('twoUp'):
            assert len(copy)==(len(original)+1)//2
            for j,after in enumerate(copy):
                thumb=after.get_pixmap(matrix=fitz.Matrix(.5,.5),colorspace=fitz.csGRAY,alpha=False,annots=False)
                actual=Image.frombytes('L',(thumb.width,thumb.height),thumb.samples)
                for side in range(2):
                    k=2*j+side
                    if k>=len(original):continue
                    before=original[k]
                    w,h=before.rect.width,before.rect.height
                    scale=min(404/w,575/h)
                    tx=11+side*416+(404-scale*w)/2
                    ty=10+(575-scale*h)/2
                    matrix=fitz.Matrix(scale/2,0,0,scale/2,tx/2,ty/2)
                    pix=before.get_pixmap(matrix=matrix,colorspace=fitz.csGRAY,alpha=False,annots=False)
                    ref=Image.frombytes('L',(pix.width,pix.height),pix.samples)
                    zone=actual.crop((pix.x,pix.y,pix.x+pix.width,pix.y+pix.height))
                    diff=ImageStat.Stat(ImageChops.difference(ref,zone)).mean[0]
                    ink=255-ImageStat.Stat(ref).mean[0]
                    image_ink=255-ImageStat.Stat(zone).mean[0]
                    if ink>1 and image_ink<ink*.43:
                        problems.append(('weak',k+1,round(ink,2),round(image_ink,2)))
                    elif diff>1 and diff>ink*.08:
                        problems.append(('shift',k+1,round(ink,2),round(diff,2)))
                    checked+=1
        else:
            for src_page,dst_page in fields['printPages'].items():
                def render(page):
                    return page.get_pixmap(matrix=fitz.Matrix(.28,.28),colorspace=fitz.csGRAY,alpha=False,annots=False).samples
                if render(original[int(src_page)-1])!=render(copy[dst_page-1]):
                    problems.append(('different',int(src_page),dst_page))
                checked+=1
    return stem,checked,problems

def verify(dist,cache,files,archive):
    for row in json.loads((dist/'data/igcse-online-files.json').read_text())['files']:
        if row['type']!='qp' or not row.get('paper'):continue
        m={'m':3,'s':6,'w':10}[row['session']]
        archive[f"{row['subject']}-{row['year']}-{m}-{row['paper']}"]=dist/row['path']
    jobs=[(k,archive.get(k,cache/(k+'-qp.pdf')),dist/r['printPdf'],r) for k,r in files.items()]
    identical=pair_pages=0
    suspects=[]
    with concurrent.futures.ProcessPoolExecutor(max_workers=4) as pool:
        for stem,checked,errors in pool.map(inspect,jobs,chunksize=4):
            if files[stem].get('twoUp'):pair_pages+=checked
            else:identical+=checked
            if errors:
                print('INSPECT',stem,errors[:3],flush=True)
                suspects.extend((stem,e) for e in errors)
    print('VISUAL',identical,'intact pages and',pair_pages,'two-up leaves checked.',len(suspects),'flagged',collections.Counter(i[0] for _,i in suspects),flush=True)
