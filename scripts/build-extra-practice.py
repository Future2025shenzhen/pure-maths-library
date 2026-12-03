"""Build question-sized images from paired source PDFs for the static site."""
import argparse
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from functools import partial
import os
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

import fitz
from PIL import Image
from question_crops import compact_question, compact_legacy, page_geometry, pearson_content_box
from extra_scope import answer_key, migrate_physics, question_scope

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'
KEYS = ('P4', 'S1', 'M1')
LOCAL_PDF_SUBJECTS = (*KEYS, 'addmaths')


def multiple_choice_paper(key, row):
    return key not in (*KEYS, 'esl', 'addmaths') and int(row['paper'][0]) <= (1 if key == 'economics' else 2)


def positions(document, key, row, scheme=False, skip=None, seed=None):
    result = {}
    math = key in KEYS
    esl = key == 'esl'
    mcq = multiple_choice_paper(key, row)
    for index, page in enumerate(document):
        if index == 0:
            continue
        words = sorted(
            [(*tuple(fitz.Rect(w[:4]) * page.rotation_matrix), *w[4:]) for w in page.get_text('words')],
            key=lambda w: (round(w[1], 1), w[0]))
        headers = [w for w in words if w[4].lower() == 'question' and w[0] < 120
                   and (key == 'addmaths' or w[1] < 160)]
        for i, (x, y, right, bottom, token, *_rest) in enumerate(words):
            if not 38 < y < page.rect.height - 37:
                continue
            if seed and index==seed[1] and len(result)+1==seed[0]:
                result[seed[0]]=(index,seed[2])
            if skip and len(result)+1==skip and token=='Due' and 65<x<78:
                result[skip]=(index,y)
            if esl and (token.lower() == 'exercise' or (token=='E' and i+1<len(words) and words[i+1][4]=='xercise')):
                candidates = [w[4] for w in words[i+1:i+5] if abs(w[1]-y)<5 and re.fullmatch('[1-7]',w[4])]
                if candidates and ((not scheme and x > page.rect.width*.32) or (scheme and x < 160)):
                    result.setdefault(int(candidates[0]), (index, y))
                continue
            if esl:
                continue
            match = re.fullmatch(r'(\d{1,2})(?:[.]|\([a-ziv]+\).*)?', token)
            if not match:
                continue
            number = int(match[1])
            expected = len(result) + 1
            if number != expected:
                continue
            if scheme:
                eligible = [h for h in headers if h[3] < y and h[0] - 15 < x < h[2] + 25]
                if key == 'addmaths':
                    eligible = [h for h in eligible if abs((x + right - h[0] - h[2]) / 2) < 17]
                if not eligible:
                    continue
                if key != 'addmaths' and not math and not mcq and not esl and '(' not in token and number > 1:
                    continue
            elif math:
                if x > 90 or not token.endswith('.'):
                    continue
            elif key == 'addmaths':
                if not 47 < x < 55 or not token.isdecimal():
                    continue
            elif not 40 < x < 72:
                continue
            result[number] = (index, y)
    return result


def question_ranges(document, starts, key, scheme=False):
    values = sorted(starts.items(), key=lambda item: item[1])
    output = {}
    geometry = {}
    for i, (number, (start, y)) in enumerate(values):
        next_page, boundary = values[i+1][1] if i+1<len(values) else (len(document), 0)
        rectangles = []
        for page_number in range(start, min(next_page + 1, len(document))):
            page = document[page_number]
            rect = page.rect
            top = max(36, y-4) if page_number == start else 38
            bottom = min(rect.height-33, boundary-5) if page_number == next_page else rect.height-33
            if bottom<=top+8:
                continue
            cut = fitz.Rect(33,top,rect.width-33,bottom)
            if page_number != start:
                content = page.get_text('text', clip=cut * page.derotation_matrix)
                if key == 'addmaths':
                    if re.search(r'^\s*BLANK PAGE\s*$', content, re.I | re.M):
                        continue
                elif re.search(r'BLANK PAGE|Copyright Acknowledgements', content, re.I):
                    if len(re.sub(r'BLANK PAGE|Copyright Acknowledgements', '', content, flags=re.I).strip()) < 20 or 'Copyright Acknowledgements' in content:
                        continue
                if not content.strip() and not page.get_image_info() and not page.get_drawings():
                    continue
            if scheme:
                if key == 'addmaths' and page_number != start:
                    for word in page.get_text('words'):
                        if word[4] == 'Question' and word[0] < 100 and word[1] < 100:
                            cut.y0 = max(cut.y0, word[3] + 2)
                    if cut.height <= 8:
                        continue
                rectangles.append([page_number + 1, list(cut)])
                continue
            if page_number not in geometry:
                geometry[page_number] = page_geometry(page)
            if key in KEYS:
                cut = pearson_content_box(page, cut, geometry[page_number])
            if key == 'addmaths':
                # Cambridge prints registration marks near the top and bottom
                # of the page outside its working area.
                top_margin = 58.5 if page_number == start and y < 60 else 60
                cut = fitz.Rect(42, max(cut.y0, top_margin), rect.width - 42, min(cut.y1, rect.height - 52))
                for box, line in geometry[page_number][0]:
                    if line.startswith('Permission to reproduce items'):
                        cut.y1 = min(cut.y1, box.y0 - 2)
                if cut.height <= 8:
                    continue
            compact = compact_question(page, cut, geometry=geometry[page_number], pearson=key in KEYS)
            if not compact and page_number == start:
                compact = [cut]
            rectangles.extend([page_number + 1, list(part)] for part in compact)
        output[number] = rectangles
    return output


def download(folder, name, url):
    path = folder / (name+'.pdf')
    if path.exists():
        with path.open('rb') as existing:
            if existing.read(5) == b'%PDF-':
                return path
    staging = path.with_suffix('.part')
    response = subprocess.run(['curl','-fsSL','--retry','1','--max-time','38',url,'-o',str(staging)],capture_output=True)
    if response.returncode:
        raise ValueError('PDF download failed')
    with staging.open('rb') as downloaded:
        if downloaded.read(5) != b'%PDF-':
            raise ValueError('Source is not a PDF')
    staging.replace(path)
    return path


def render(document, rects, folder, stem):
    output = []
    for segment, (page, coordinates) in enumerate(rects):
        cut = fitz.Rect(coordinates)
        pix = document[page-1].get_pixmap(matrix=fitz.Matrix(2,2),clip=cut,colorspace=fitz.csGRAY,alpha=False)
        name = f'{stem}-{segment}.webp'
        image = Image.frombytes('L', (pix.width, pix.height), pix.samples)
        bbox = image.point(lambda pixel: 255 if pixel < 217 else 0).getbbox()
        if bbox:
            image = image.crop((0, max(0, bbox[1]-7), image.width, min(image.height, bbox[3]+7)))
        elif segment:
            continue
        # Keep anti-aliasing in fine typesetting while compressing flat page graphics.
        image.point(lambda value: round(value*7/255)*255//7).convert('RGB').save(
            folder/name, 'WEBP', lossless=True, method=3)
        output.append([name,image.width,image.height,page])
    return output


def build(item, cache, dest, fetch):
    key,row=item
    stem=f"{key}-{row['year']}-{row['month']}-{row['paper'] or 'base'}"
    try:
        paths=[download(cache,stem+'-'+kind,row[kind]) if fetch else cache/(stem+'-'+kind+'.pdf') for kind in ('qp','ms')]
        with fitz.open(paths[0]) as qp, fitz.open(paths[1]) as ms:
            qstarts=positions(qp,key,row)
            astarts=positions(ms,key,row,True)
            is_mcq=multiple_choice_paper(key,row)
            omitted = set()
            if stem in {'economics-2021-10-11','economics-2021-10-12','economics-2021-10-13'}:
                omitted.add(22)
                qstarts=positions(qp,key,row,skip=22)
            if stem=='biology-2020-10-42':
                qstarts=positions(qp,key,row,seed=(3,6,61))
            if key=='economics' and row['paper'][0]=='2':
                if stem=='economics-2021-10-22':
                    qstarts=positions(qp,key,row,seed=(1,1,38))
                qstarts[1]=(1,38)
            if is_mcq:
                if len(qstarts) != (30 if key=='economics' else 40):
                    raise ValueError('unexpected MCQ question count')
            if key=='esl' and qstarts.keys()!=set(range(1,7)):
                raise ValueError('exercise numbering not verified')
            if not is_mcq and key!='esl':
                minimum = 5 if key in KEYS or key=='economics' else (1 if row['paper'][0] in '56' else 4)
                if len(qstarts)<minimum:
                    raise ValueError('question numbering not verified')
            if key == 'addmaths':
                # Some schemes put a standalone calculation in the question
                # column after the final answer. Use the numbered paper as anchor.
                astarts = {number: start for number, start in astarts.items() if number in qstarts}
                if len(qstarts) < 8 or qstarts.keys() != astarts.keys():
                    raise ValueError(f'question and mark-scheme numbering differ: {list(qstarts)} / {list(astarts)}')
            qrects=question_ranges(qp,qstarts,key)
            arects=question_ranges(ms,astarts,key,True)
            if key == 'addmaths' and (qrects.keys() != arects.keys() or not all(qrects.values()) or not all(arects.values())):
                raise ValueError('question or answer crop is missing')
            choice_answers=answer_key(ms) if is_mcq else {}
            out=[]
            detected_marks = 0
            for number,rects in qrects.items():
                if number in omitted:
                    continue
                answer=arects.get(number,[]) if number+1 in astarts or astarts.keys()==qstarts.keys() else []
                qtext='\n'.join(qp[p-1].get_text('text',clip=fitz.Rect(rect)*qp[p-1].derotation_matrix,sort=is_mcq) for p,rect in rects)
                if key == 'addmaths':
                    detected_marks += sum(int(mark) for mark in re.findall(r'\[\s*(\d{1,2})\s*\]', qtext))
                topics, complete = question_scope(key, qtext, number=number, year=row['year'], mcq=is_mcq,
                                                  answer=choice_answers.get(number), paper=stem,
                                                  scheme_text='\n'.join(ms[p-1].get_text('text', clip=fitz.Rect(c)*ms[p-1].derotation_matrix)
                                                                         for p,c in answer) if key == 'addmaths' else '')
                record={'n':number,'topics':topics,'scopeComplete':complete,'qPage':rects[0][0],'aPage':answer[0][0] if answer else 1}
                if dest:
                    record.update(q=render(qp,rects,dest,f'{stem}-q{number}'),a=render(ms,answer,dest,f'{stem}-a{number}'))
                else:
                    record['a']=bool(answer)
                out.append(record)
            if key == 'addmaths' and detected_marks != 80:
                raise ValueError(f'expected all 80 marks in question crops, found {detected_marks}')
            return key,stem,out,None
    except (ValueError,RuntimeError,IndexError,FileNotFoundError) as error:
        return key,stem,[],str(error)


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--cache',type=Path)
    parser.add_argument('--offline',action='store_true')
    parser.add_argument('--audit-only',action='store_true')
    parser.add_argument('--output',type=Path,default=DIST)
    parser.add_argument('--subject', action='append', help='Build only these subjects in a scratch output directory')
    args=parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        cache=args.cache or Path(tmp)
        cache.mkdir(parents=True,exist_ok=True)
        catalog=json.loads((DIST/'data/extra-papers.json').read_text())
        if args.subject:
            if not args.audit_only and args.output.resolve() == DIST.resolve():
                parser.error('--subject needs --audit-only or a separate --output directory')
            catalog={key:catalog[key] for key in args.subject}
        assets=None
        if not args.audit_only:
            assets=args.output/'assets/extra-practice'
            assets.mkdir(parents=True,exist_ok=True)
            (args.output/'data').mkdir(parents=True,exist_ok=True)
        grouped={key:{} for key in catalog}
        jobs=[(key,row) for key,rows in catalog.items() for row in rows]
        if not args.offline:
            downloads=[(f"{key}-{row['year']}-{row['month']}-{row['paper'] or 'base'}-{kind}",row[kind])
                       for key,row in jobs for kind in ('qp','ms')]
            def download_one(item):
                try:
                    download(cache,*item)
                except ValueError as error:
                    print(item[0],error,flush=True)
            with ThreadPoolExecutor(max_workers=24) as pool:
                for _ in pool.map(download_one,downloads):
                    pass
        if assets:
            pdf_assets = args.output/'assets/extra-papers'
            pdf_assets.mkdir(parents=True, exist_ok=True)
            downloads = {}
            for key, row in jobs:
                if key not in LOCAL_PDF_SUBJECTS:
                    continue
                stem = f"{key}-{row['year']}-{row['month']}-{row['paper'] or 'base'}"
                for kind, field in [('qp', 'downloadQp'), ('ms', 'downloadMs')]:
                    source = cache/f'{stem}-{kind}.pdf'
                    if source.is_file():
                        shutil.copyfile(source, pdf_assets/source.name)
                        downloads.setdefault(stem, {})[field] = f'assets/extra-papers/{source.name}'
            (args.output/'data/extra-downloads.json').write_text(json.dumps(downloads, separators=(',', ':'))+'\n')
            if args.output.resolve() == DIST.resolve():
                compact_legacy(DIST)
                migrate_physics(DIST)
        workers=max(1,min(8,len(os.sched_getaffinity(0))))
        with ProcessPoolExecutor(max_workers=workers) as pool:
            for key,stem,rows,error in pool.map(partial(build,cache=cache,dest=assets,fetch=False),jobs,chunksize=1):
                if error:
                    print(stem,error,flush=True)
                else:
                    grouped[key][stem]=rows
        for key,papers in grouped.items():
            print(key,len(papers),'of',len(catalog[key]),'papers;',sum(map(len,papers.values())),'questions;',sum(bool(q.get('a')) for rows in papers.values() for q in rows),'answer crops;',sum(bool(q['topics']) for rows in papers.values() for q in rows),'chapter matches;',sum(q['scopeComplete'] for rows in papers.values() for q in rows),'complete scopes',flush=True)
            if assets:
                if len(papers) < len(catalog[key]) * (1 if key == 'addmaths' else .95):
                    raise SystemExit(f'Unexpected extraction shortfall for {key}; previous site remains live')
                (args.output/f'data/extra-practice-{key}.json').write_text(json.dumps(papers,separators=(',',':'))+'\n')


if __name__=='__main__':
    main()
