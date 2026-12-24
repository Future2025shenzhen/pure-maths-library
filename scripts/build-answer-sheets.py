"""Derive answer controls and marking hints from the paired Cambridge papers.
Run after practice packs are built. Only publish marking text separately from forms.
"""
import argparse
import gzip
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import re
import subprocess
import tempfile
from urllib.parse import urlparse

import fitz

ROOT = Path(__file__).resolve().parents[1] / 'dist'
DATA = ROOT / 'data'
LABEL = re.compile(r'([1-9]\d?)((?:\([a-z]{1,4}\)){0,3})$')
MARK = re.compile(r'[ABCM]?(\d{1,2})$')
REPLACE = str.maketrans({'\uf0b4':'×','\uf0ac':'←','\uf09f':'•','\uf0fc':'✓','\uf0a3':'≤','\uf02d':'−','\uf0b0':'°','\uf0b3':'≥','\uf0d6':'√','\uf020':' ','\uf0b7':'•','\uf0e0':'→'})


def lines_on(page):
    """Group in visible coordinates, including /Rotate 90 and superscripts."""
    matrix = page.rotation_matrix
    raw = []
    for x,y,x2,y2,value,*_ in page.get_text('words'):
        x,y,x2,y2 = fitz.Rect(x,y,x2,y2) * matrix
        if y < 32 or y2 > page.rect.height-33 or value in ("©", "UCLES"):
            continue
        raw.append(((y+y2)/2, x, x2, value.translate(REPLACE)))
    rows = []
    for y,x,x2,value in sorted(raw):
        if not rows or y - rows[-1][0] > 4.6:
            rows.append((y,[]))
        rows[-1][1].append((x,x2,value))
    for y,words in rows:
        yield y,sorted(words)


def scheme(pdf):
    parts = {}
    current = None
    left = right = None
    for page in pdf:
        for y,words in lines_on(page):
            header = {t:(x,x2) for x,x2,t in words}
            if 'Mark' in header:
                header.setdefault('Marks',header['Mark'])
            if {'Question','Answer','Marks'} <= header.keys():
                left = header['Question'][1] + 7
                right = header['Marks'][0] - 8
                mark_end = header['Marks'][1]
                continue
            if not left or y<51 or 'Page' in header and 'of' in header:
                continue
            label = ''.join(t for x,x2,t in words if x2 < left)
            label = re.sub(r'^(\d+)([a-h])',r'\1(\2)', label)
            match = LABEL.fullmatch(label)
            if match:
                current = parts.setdefault(label,dict(n=int(match[1]),label=match[2],marks=0,codes=[],lines=[],page=page.number+1))
            if not current:
                continue
            marks = [v for x,x2,v in words if x >= right and x2 >= mark_end - (18 if v.isdigit() else 12) and MARK.fullmatch(v)]
            if marks:
                current['codes'].append(marks[-1])
            body = [(round(x),v) for x,x2,v in words if x2>=left and x<right and (x2<right+4 or not re.fullmatch(r'\([ABCM]\d\)', v))]
            if body:
                current['lines'].append(body)
    for r in parts.values():
        # An A2/A3 award subsumes the indented compensatory C1 rows.
        includes_method = any(re.fullmatch(r'A[2-9]', code) for code in r['codes'])
        r['marks'] = sum(int(MARK.fullmatch(c)[1]) for c in r['codes']
                         if not (includes_method and c.startswith('C')))
    return [r for r in parts.values() if r['marks']]


def expected(paper):
    if paper['group']=='paper4': return 80
    if paper['group']=='paper6': return 40
    if paper['group']=='paper2' and paper['year']<2023: return 50
    return 75


def split_question(text):
    text = re.sub(r'\s+', ' ', re.sub(r'[.…_]{3,}', ' ', text))
    pieces = re.split(r'\[\s*([1-9]|1[0-5])\s*\]',text)
    result = []
    letter = ''
    for prompt, value in zip(pieces[::2], pieces[1::2]):
        tokens = re.findall(r'\(([a-h]|i{1,3}|iv|v|vi{1,3}|ix|x)\)',prompt)
        roman = ''
        for t in tokens:
            if t in 'abcdefgh':
                letter = '('+t+')'
                roman = ''
            else:
                roman = '('+t+')'
        result.append((letter+roman,int(value),prompt.strip()))
    return result


def align(q, text, rows):
    """Preserve official subpart labels. Printed QP totals take precedence."""
    bits = split_question(text)
    total = q.get('marks') or 0
    printed = re.search(r'\[Total:\s*(\d+)',text,re.I)
    if not total and printed: total = int(printed[1])
    if not total and bits and len(bits)==len(rows) and q['id'].startswith('PHY-'):
        total = sum(b[1] for b in bits)
    if not total and rows: total = sum(r['marks'] for r in rows)
    if not total and bits: total = sum(b[1] for b in bits)
    same = sum(r['marks'] for r in rows)==total
    valid = sum(b[1] for b in bits)==total
    if rows and (same or valid and len(bits)==len(rows)):
        for i,row in enumerate(rows):
            prompt = bits[i][2] if len(bits)==len(rows) else next((p for a,m,p in bits if a==row['label']),text if len(rows)==1 else '')
            yield row['label'], row['marks'] if same else bits[i][1], prompt, row
    elif bits and valid:
        for i,(label,marks,prompt) in enumerate(bits):
            unique = label and sum(b[0]==label for b in bits)==1
            row = next((r for r in rows if unique and r['label']==label and r['marks']==marks),None)
            yield label if unique else (' · '+str(i+1) if len(bits)>1 else ''),marks,prompt,row
    else:
        yield '',total or None,text,None


def clean(text):
    text = text.translate(str.maketrans({'\uf06d':'µ','\uf072':'ρ','\uf071':'θ','\uf070':'π','\uf06c':'λ','\uf057':'Ω','\uf044':'Δ','\uf061':'α','\uf062':'β','\uf067':'γ','\uf0b1':'±','\uf03d':'=','\uf0ae':'→','\uf0d7':'×'}))
    text = re.sub(r'([×x]\s*10)([–−-]?\d{1,2})\b', r'\1^\2', text)
    text = re.sub(r'(?<=\d)[\u2009\u202f ](?=\d{3}\b)', '', text)
    return ' '.join(text.split())


def grading_points(lines):
    # Bullet and numbered alternatives, stopping before worked examples.
    points = []
    bullet = re.compile(r'^(?:[•●▪]|[1-9][.)]?\s+)')
    lines = [re.sub(r'^[−–] ', '• ',s) for s in lines]
    has_bullets = any(s.startswith('•') for s in lines)
    for s in lines:
        if re.match(r'(?i)(?:example|sample (?:answer|code)|alternativ|award |marking |note:|max \d)',s) and points:
            break
        if re.search(r'[\ue000-\uf8ff]', s) or re.search(r'(?i)\b(?:marks? for|any \w+ from|one mark|award|[1-9] marks?)\b',s):
            continue
        if has_bullets and not s.startswith('•'):
            if points and s.startswith(('…','...')): points[-1]+=' '+s
            continue
        s = re.sub(r'^[•●▪]\s*','',s).strip('.… ')
        if re.match(r'^\d\s+[A-Za-z]',s) and len(s)>14: s=bullet.sub('',s)
        if not s or s.lower() in ('or','and','e.g','e.g.','either','any of','example','answer'):continue
        if len(s)<=220 and s not in points: points.append(s)
    return points[:14]


def threshold_table(lines,marks,n):
    numbers = dict(zip('one two three four five six seven eight nine ten'.split(),range(1,11)))
    rule = {}
    for line in lines:
        s = re.sub(r'\b[a-z]+\b',lambda m:str(numbers.get(m[0],m[0])),line.lower())
        for hit in re.finditer(r'\b(\d+) marks? (?:for|per) (?:all )?(\d+)(?:(?:[/–-]| or )\d+)? correct',s):
            rule[int(hit[1])] = int(hit[2])
        step = re.match(r'1 mark for every (\d+) correct\b',s)
        if step and int(step[1])*marks==n:
            return [v*int(step[1]) for v in range(1,marks+1)]
    if sorted(rule)==list(range(1,marks+1)) and rule[marks]==n:
        values=[rule[m] for m in range(1,marks+1)]
        if values==sorted(values): return values
    if n==marks:return list(range(1,n+1))
    return None


def table_control(lines, body, prompt, marks):
    if re.search(r'truth table',prompt,re.I):
        for i,s in enumerate(lines):
            s=re.sub(r'(?i)working space |input ', '', s)
            s=re.sub(r'(?i)\boutput$', 'Output', s)
            if not re.fullmatch(r'[A-Z](?: [A-Z]){1,3} (?:[A-Z]|Output)',s):continue
            heads=s.split()
            rows=[v.split() for v in lines[i+1:] if re.fullmatch(r'[01](?: [01]){2,4}',v)]
            if len(rows)!=2**(len(heads)-1) or not all(len(row)==len(heads) for row in rows):continue
            if len({tuple(row[:-1]) for row in rows})!=len(rows):continue
            return (dict(kind='truth',heads=heads,given=[r[:-1] for r in rows]),
                    dict(cells=[row[-1] for row in rows],thresholds=threshold_table(lines,marks,len(rows))))
    # Use only the preprinted column for labels. Keep the other column in the
    # marking file. A slash in the data type Date/Time is not an alternative.
    field=re.search(r'\bField(?: name)? Data type\s+(.+)$',prompt,re.I)
    if field:
        for i,s in enumerate(lines):
            if not re.fullmatch(r'Field(?: name)? Data type',s,re.I):continue
            labels=field[1].split()
            samples=lines[i+1:]
            if not 2<=len(labels)==len(samples)<=10:continue
            for reverse in (False,True):
                values=[]
                for word,line in zip(labels,samples):
                    parts=line.rsplit(' ',1) if reverse else line.split(' ',1)
                    if len(parts)!=2 or word.lower()!=parts[int(reverse)].lower():break
                    values.append(parts[1-int(reverse)])
                if len(values)!=len(labels):continue
                choices=[re.split(r'/{1,2}(?!time\b)',v,flags=re.I) for v in values]
                choices=[[w.strip() for w in row if w.strip()] for row in choices]
                if not all(choices):continue
                return (dict(kind='table',rows=len(labels),cols=1,labels=labels,
                             axis='Data type' if reverse else 'Field',heads=['Field' if reverse else 'Data type']),
                        dict(cells=values,alternatives=choices,thresholds=threshold_table(lines,marks,len(labels))))
    if re.search(r'\btick\b|✓|✔',prompt,re.I):
        xs = sorted({x for line in body for x,t in line if t in ('(✓)','(✔)','(√)')})
        ticks = [[x for x,t in line if t in ('✓','√','✔')] for line in body]
        ticks = [row for row in ticks if row]
        if 2<=len(xs)<=6 and len(ticks)>=2 and all(min(abs(x-z) for z in xs)<14 for row in ticks for x in row):
            answer=[[min(range(len(xs)),key=lambda i:abs(xs[i]-x)) for x in row] for row in ticks]
            return (dict(kind='checks',rows=len(answer),cols=len(xs)),
                    dict(checks=answer,thresholds=threshold_table(lines,marks,len(answer))))
    if re.search('trace table',prompt,re.I):
        for i,line in enumerate(body[:-2]):
            if not 3<=len(line)<=10 or not all(re.fullmatch(r'[\w()\[\],]+',t) and t.lower() in prompt.lower() for _,t in line): continue
            following=body[i+1:]
            entries=[row for row in following if any(re.fullmatch(r'-?\d+(\.\d+)?',t) for _,t in row)]
            if len(entries)<3:continue
            return dict(kind='table',cols=len(line),rows=max(8,min(len(entries)+2,20)),heads=[t for _,t in line]),{}
    return None


def controls(subject,q,text,rows):
    if subject=='physics' and q['paperType']==2:
        return [dict(label='',marks=0 if q.get('answer')=='Question Discounted' else 1,kind='choice')],[dict(choice=q.get('answer'))]
    forms,keys=[],[]
    for label,marks,prompt,row in align(q,text,rows):
        body=row['lines'] if row else []
        lines = [clean(' '.join(t for _,t in line)) for line in body]
        pts=grading_points(lines)
        form=dict(label=label,marks=marks,kind='text')
        key=dict(points=pts) if pts else {}
        if row: key['page']=row['page']
        low=prompt.lower()
        table=table_control(lines,body,prompt,marks) if marks else None
        if table:
            form.update(table[0])
            key.update(table[1])
        elif subject=='cs' and marks==1 and len(pts)==1 and re.fullmatch('[A-D]',pts[0]) and re.search(r'\btick\b|box|circle|choose|correct answer',low):
            form['kind']='choice'
            key['choice']=pts[0]
        elif subject=='cs' and marks==1 and len(pts)==1 and re.fullmatch(r'[01 ]{4,32}|[\w-]{1,32}',pts[0]):
            form['kind']='short'
            key['exact']=pts[0]
        elif subject=='cs' and len(pts)==marks and marks>1 and re.search(r'terms?|words?|gaps|missing',low) and all(re.fullmatch(r'[\w-]+(?: [\w-]+)?',p) for p in pts) and any('correct place' in s or 'correct ' in s and 'order' in s for s in lines):
            form.update(kind='table',rows=marks,cols=1,heads=['按空格顺序填写'])
            key.update(cells=pts,thresholds=list(range(1,marks+1)))
        elif re.search(r'(?:write|complete|design|use|using|give|amend|provide|rewrite|develop|construct).{0,100}(?:pseudocode|sql|algorithm|program code)|(?:pseudocode|sql).{0,50}(?:to |that )',low) or (subject=='cs' and q['paperType']==2 and (marks or 0)>=12):
            form['kind']='code'
            if 'sql' in low:
                for j,line in enumerate(lines):
                    if not line.startswith('SELECT '):continue
                    clauses=[s for s in lines[j:j+5] if not re.match(r'(?i)one mark',s)]
                    if len(clauses)==3 and re.fullmatch(r'FROM [\w$]+',clauses[1]) and clauses[2].startswith('WHERE ') and all('//' not in s for s in clauses):
                        key['sql']='\n'.join(clauses)
                        break
        elif re.search(r'(?:\btick\b|✓|✔).{0,100}(?:row|column|each|table)|(?:row|column|each|table).{0,100}(?:\btick\b|✓|✔)',low):
            form.update(kind='checks',rows=min(marks or 4,8),cols=2)
        elif re.search(r'\b(tick|circle)\b.{0,85}(?:box|correct|following|statement|one|two|three)',low):
            form.update(kind='ticks',count=2 if re.search(r'justify|give a reason',low) else 4)
        elif re.search(r'complete .{0,65}\btable\b|fill in the table|(?:enter|record) .{0,50} in (?:the )?table|table .{0,80}(?:complete|missing)|parity (?:bit|byte).{0,160}(?:bit|byte)',low):
            form.update(kind='table',rows=8 if 'truth table' in low else min(max(marks or 4,3),8),cols=1 if 'truth table' in low else 2)
        elif re.search(r'\b(draw|sketch|plot|label on|show on|mark on|add to fig|annotate|join)\b',low):
            form['kind']='draw'
        elif subject=='physics' and (re.search(r'\b(calculate|determine|work out|find|deduce the|estimate the)\b',low) or re.search(r'\d\s*(?:N|J|kg|cm|ms|m|Pa|s|W|A|V|Hz)\b', ' '.join(pts[:1]))):
            form['kind']='number'
            if row:
                # Numeric candidates only from final-answer rows, not substitutions.
                candidates=[]
                for s in lines:
                    if any(k in s for k in ('× 1.', 'AND',' and ','{',' or use ','max ')): continue
                    for fragment in re.split(r'\s+OR\s+',s):
                        frag=re.sub(r'^\([^)]*=\s*\)\s*','',fragment)
                        frag=re.sub(r'^[A-Za-z]{1,3}\s*=\s*','',frag)
                        frag=frag.replace('(.0)','').replace('(','').replace(')','').replace('–','-').replace('−','-')
                        if re.fullmatch(r'-?\d+(?:\.\d+)?(?:\s*×\s*10\^-?\d+)?(?:\s*[A-Za-zΩ°µ%]+(?:\s*/?\s*[A-Za-z]+)?[²³\d-]*)?',frag):
                            candidates.append(frag)
                    if candidates:break
                if candidates:key['numbers']=candidates[:6]
        elif marks==1:form['kind']='short'
        if form['kind']=='table' and form.get('rows') and 'cells' in key: form['fixed']=True
        if form['kind']=='checks' and key.get('checks'): form['fixed']=True
        if not row: key['manual']=True
        forms.append(form)
        keys.append(key)
    return forms,keys



def tick_targets(paper,questions,forms):
    """Only activate printed boxes when all four A–D baselines match, in order."""
    path=paper.get('qp','')
    if not path.startswith('assets/igcse/') or not (ROOT/path).is_file():return
    with fitz.open(ROOT/path) as pdf:
        for q in questions:
            choices=[f for f in forms[q['id']] if f['kind']=='choice']
            if not choices:continue
            boxes=[]
            for page_index,segment in enumerate(q['pages']):
                if not segment.get('crop'):continue
                page=pdf[segment['page']-1]
                if page.rotation:continue
                x,y,w,h=segment['crop']
                x,w=x*page.rect.width,w*page.rect.width
                y,h=y*page.rect.height,h*page.rect.height
                letters=[(x0,(y0+y1)/2,t) for x0,y0,x1,y1,t,*_ in page.get_text('words') if t in 'ABCD' and len(t)==1]
                candidates=[]
                for path in page.get_drawings():
                    r=path['rect']
                    if not (16<r.width<35 and abs(r.width-r.height)<1 and x<=r.x0<=x+w-r.width+0.5 and y<=r.y0<=y+h-r.height+0.5):continue
                    letter=next((t for x0,cy,t in letters if x0<r.x0 and abs(cy-(r.y0+r.y1)/2)<7),None)
                    if not letter:continue
                    bounds=[round(v*100,3) for v in [(r.x0-x)/w,(r.y0-y)/h,r.width/w,r.height/h]]
                    candidates.append((r.y0,letter,[page_index]+bounds))
                boxes.extend(sorted(candidates))
            if ''.join(b[1] for b in boxes)=='ABCD'*len(choices):
                for i,f in enumerate(choices):f['targets']=[b[2] for b in boxes[i*4:i*4+4]]


def download(link,target):
    return subprocess.run(['curl','-fsSL','--proto','=https','--max-redirs','3',
        '--retry','2','--max-time','18','--retry-max-time','32',
        '--max-filesize','5000000',link,'-o',str(target)],capture_output=True).returncode==0


def restore_last_page(bank, prompts, folder):
    # This last page also contains the copyright notice. The legacy previews
    # discarded it together with the second half of Q10. Use the original PDF.
    ident='PHY-2025-S-42-Q10'
    q=next((v for v in bank['questions'] if v['id']==ident),None)
    if not q or any(item['page']==20 for item in q['pages']):return
    link=q['pages'][0]['pdf']
    assert link=='https://pastpapers.papacambridge.com/directories/CAIE/CAIE-pastpapers/upload/0625_s25_qp_42.pdf'
    source=folder/'0625_s25_qp_42.pdf'
    if download(link,source):
        try:
            with fitz.open(source) as doc:
                if len(doc)!=20 or '0625/42' not in doc[0].get_text():return
                page=doc[19]
                rect=fitz.Rect(43,59,page.rect.width-43,490)
                text=' '.join(page.get_text(clip=rect).split())
                if 'supernova' not in text.lower() or not re.search(r'Total:\s*10',text):return
                if [m for _,m,_ in split_question(text)]!=[4,1]:return
                path='physics-2025-6-42-q10-page20.png'
                image=page.get_pixmap(matrix=fitz.Matrix(2.5,2.5),clip=rect,colorspace=fitz.csGRAY)
                image.save(ROOT/'assets/extra-practice'/path)
                q['pages'].append(dict(pdf=link,page=20,image=[path,image.width,image.height]))
                prompts[ident]+=' '+text
                for name,obj in [('practice',bank),('practice-search',prompts)]:
                    (DATA/f'physics-{name}.json').write_text(json.dumps(obj,ensure_ascii=False,separators=(',',':')))
                packed=DATA/'start-physics.json.gz'
                if packed.is_file():
                    content=json.loads(gzip.decompress(packed.read_bytes()))
                    content['bank']=bank
                    packed.write_bytes(gzip.compress(json.dumps(content,ensure_ascii=False,separators=(',',':')).encode()))
                print('Restored original page 20:',ident)
        except (ValueError,RuntimeError,IndexError):
            print('Use the original PDF link on the answer sheet for Q10(b)')


def supplemental(paper, folder):
    # Same link as the published paper directory. Never replace an existing image
    # or substitute another session if the remote PDF is no longer available.
    link=paper.get('ms','')
    url=urlparse(link)
    if url.scheme!='https' or url.hostname!='pastpapers.papacambridge.com':return
    code='0478' if paper.get('id','').startswith('0478') else '0625'
    name=f"{code}_{paper['session']}{paper['year']%100:02d}_ms_{paper['paper']}.pdf"
    if url.path.split('/')[-1]!=name:return
    target=folder/name
    if not download(link,target):return
    try:
        with fitz.open(target) as pdf:
            first=' '.join(pdf[0].get_text().split())
            if f"{code}/{paper['paper']}" not in first or str(paper['year']) not in first or 'MARK SCHEME' not in first.upper():return
            rows=scheme(pdf)
            return rows
    except (ValueError,RuntimeError,IndexError):pass


def build(subject,remote):
    load=lambda name:json.loads((DATA/f'{subject}-{name}.json').read_text())
    bank=load('practice')
    prompts=load('practice-search')
    groups=defaultdict(list)
    for q in bank['questions']:
        groups[q['paper']].append(q)
    papers=[p for p in bank['papers'] if p['id'] in groups and not (subject=='physics' and p['group']=='paper2')]
    schemes={}
    with tempfile.TemporaryDirectory() as tmp, ThreadPoolExecutor(max_workers=6) as pool:
        if subject=='physics' and remote:
            restore_last_page(bank,prompts,Path(tmp))
        futures={}
        for p in sorted(papers,key=lambda p: not p.get('ms','').startswith('https:')):
            path=p.get('ms','')
            if path.startswith('assets/igcse/') and (ROOT/path).is_file():
                with fitz.open(ROOT/path) as doc: schemes[p['id']]=scheme(doc)
            elif remote: futures[p['id']]=pool.submit(supplemental,p,Path(tmp))
        for key,job in futures.items():
            result=job.result()
            if not result: continue
            paper=next(p for p in papers if p['id']==key)
            if sum(r['marks'] for r in result)==expected(paper):
                schemes[key]=result
            else:
                # Keep only questions whose labels and marks can be verified
                # independently against the printed paper.
                matched=[]
                for q in groups[key]:
                    candidate=[r for r in result if r['n']==q['number']]
                    printed=[(a,m) for a,m,_ in split_question(prompts[q['id']])]
                    if printed==[(r['label'],r['marks']) for r in candidate]:
                        matched.extend(candidate)
                if matched:schemes[key]=matched
                print('Individually verified',key,len(matched),'of',len(result),'parts')
    forms,keys={},{}
    for p in bank['papers']:
        qs=groups[p['id']]
        for q in qs:
            items=[r for r in schemes.get(q['paper'],[]) if r['n']==q['number']]
            prompt=prompts.get(q['id'],'') or q.get('searchText','')
            last=q['id']=='PHY-2025-S-42-Q10'
            if last:
                q['marks']=10
                # Printed labels and marks, checked on QP pp.19–20 and MS p.19.
                if not any(page['page']==20 for page in q['pages']):
                    prompt+=' (b) (i) [4] (ii) [1] [Total: 10]'
                labels=['(a)(i)','(a)(ii)','(a)(iii)','(b)(i)','(b)(ii)']
                items=[r for r in items if r['label'] in labels and r['marks']==[2,1,2,4,1][labels.index(r['label'])]]
            entries,answers=controls(subject,q,prompt,items)
            if last:
                assert [v['marks'] for v in entries]==[2,1,2,4,1]
                for v,label in zip(entries,labels):v['label']=label
                entries[3].update(kind='table',rows=4,cols=1,heads=['Fig. 10.1'],fixed=True)
                entries[4]['kind']='short'
            if q.get('marks') and q.get('answer')!='Question Discounted':
                assert sum(f['marks'] or 0 for f in entries)==q['marks'],q['id']
            forms[q['id']],keys[q['id']]=entries,answers
        if subject=='cs':tick_targets(p,qs,forms)
        total=sum(f['marks'] or 0 for q in qs for f in forms[q['id']])
        if qs and p in papers and total!=expected(p):
            print('Check paper total against original:',p['id'],total,'expected',expected(p))
    assert len(forms)==len(bank['questions'])==len(keys)
    for name,value in [('forms',forms),('keys',keys)]:
        (DATA/f'{subject}-answer-{name}.json').write_text(json.dumps(value,ensure_ascii=False,separators=(',',':'))+'\n')
    print(subject,len(forms),'questions;',len(schemes),'paired written schemes of',len(papers),
          Counter(f['kind'] for rows in forms.values() for f in rows),flush=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--supplement',action='store_true')
    args=parser.parse_args()
    for subject in ('cs','physics'):build(subject,args.supplement)
