"""Build question-sized images from paired source PDFs for the static site."""
import argparse
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from functools import partial
import os
import json
import math
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

import fitz
from PIL import Image
from print_maths import build_print_copies, build_other_copies
from practice_previews import prepare_practice_previews
from question_crops import compact_question, compact_legacy, page_geometry, pearson_content_box, maths_cut, maths_preview
from extra_scope import answer_key, migrate_physics, question_scope

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'
MARKS = json.loads((DIST/'data/exam-analysis.json').read_text())
KEYS = ('P1', 'P2', 'P3', 'P4', 'S1', 'M1')
LOCAL_PDF_SUBJECTS = (*KEYS, 'addmaths')
PEARSON_LAYOUTS = (*KEYS, 'edexcel-further')
CAMBRIDGE_MATH_LAYOUTS = ('addmaths', 'cambridge-maths')
NEW_MATH_SUBJECTS = ('cambridge-maths', 'edexcel-further')
CROP_SCALE = 2.55
INK_BOUNDS = [255 if level < 245 else 0 for level in range(256)]
GRAYSCALE_PALETTE = [round(level / 17) * 17 for level in range(256)]


def multiple_choice_paper(key, row):
    return key not in (*PEARSON_LAYOUTS, *CAMBRIDGE_MATH_LAYOUTS, 'cs', 'esl') and int(row['paper'][0]) <= (1 if key == 'economics' else 2)

def pearson_scheme_positions(document, count, component):
    starts = {}
    columns = {}
    pages = {index: sorted(page.get_text('words'), key=lambda word: (round(word[1]), word[0]))
             for index, page in enumerate(document) if index >= 3}
    for index, words in pages.items():
        for word in words:
            if word[4].lower() not in ('q', 'qu', 'question') or word[0] > 112:
                continue
            if any(other[4].lower().startswith('scheme') and word[0] < other[0] and abs(word[1]-other[1]) < 30
                   for other in words):
                columns[index] = ((word[0]+word[2])/2, word[1])
                break
    if not columns:
        for index, words in pages.items():
            text = document[index].get_text()[:500].lower()
            if 'general ' in text or 'all a marks' in text:
                continue
            marker = next((word for word in words if word[0] < 115 and word[1] < 180
                           and re.fullmatch(r'1[.]?(?:a|\([aiv]+\))?', word[4])), None)
            if marker and any(re.fullmatch(r'[MAB][1-9](?:[A-Z][0-9])?', word[4]) for word in words):
                columns[index] = ((marker[0]+marker[2])/2, marker[1]-3)
                break
        if not columns:
            return starts
    first = min(columns)
    column = columns[first][0]
    for index, words in pages.items():
        if index < first - 1:
            continue
        if index in columns:
            column, heading = columns[index]
        else:
            heading = 0
        header_y = heading if 20 < heading < 180 else 20
        # Continuation layouts can shift the first answer column. An
        # unheaded page can also precede the first repeated table header.
        wide_column = index not in columns
        if index < first and not any(re.fullmatch(r'[MAB][1-9](?:[A-Z][0-9])?', word[4]) for word in words):
            continue
        for x, y, right, _, token, *_ in words:
            number = len(starts) + 1
            if number > count:
                return starts
            if not header_y < y < document[index].rect.height - 16:
                continue
            previous = starts.get(number - 1)
            if previous and previous[0] == index and y < previous[1] + 10:
                continue
            aligned = abs((x+right)/2 - column) <= 25
            subpart = bool(re.fullmatch(rf'Q?{number}\.?(?:[a-i]\)?|(?:\([a-zivx]+\))+(?:\+\([ivx]+\))?)', token))
            if not aligned and not (wide_column and x < 105 and y < 165 and subpart):
                continue
            bare = token == str(number) and (not component.startswith('D1') or y < 190)
            if subpart or re.fullmatch(rf'Q?\.?{number}[.*]', token) or bare:
                starts[number] = (index, y)
    return starts


def orient_cambridge_scheme(document):
    for page in document:
        for block in page.get_text('dict', flags=fitz.TEXTFLAGS_DICT & ~fitz.TEXT_PRESERVE_IMAGES)['blocks']:
            heading = next((line for line in block['lines']
                            if any(span['text'].strip() == 'Question' for span in line['spans'])), None)
            if heading:
                x, y = heading['dir']
                rotation = (-90 * round(math.atan2(y, x) / (math.pi / 2))) % 360
                if page.rotation != rotation:
                    page.set_rotation(rotation)
                break


def positions(document, key, row, scheme=False, skip=None, seed=None, pages=None):
    result = {}
    math = key in PEARSON_LAYOUTS
    recent = row.get("additional", False) or (row["year"], row["month"]) >= (2025, 10) or key in ("cs", "physics")
    esl = key == 'esl'
    mcq = multiple_choice_paper(key, row)
    for index in pages if pages is not None else range(1, len(document)):
        page = document[index]
        words = sorted(
            [(*tuple(fitz.Rect(w[:4]) * page.rotation_matrix), *w[4:]) for w in page.get_text('words')],
            key=lambda w: (round(w[1], 1), w[0]))
        headers = [w for w in words if w[4].lower() == 'question' and w[0] < 120
                   and (key in CAMBRIDGE_MATH_LAYOUTS or (recent and not math) or w[1] < 160)]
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
            if recent and scheme and key in KEYS:
                # Recent Pearson answers start below the Question Number heading.
                if y > 200 or not any(0 < y-h[1] < 130 and abs((x+right-h[0]-h[2])/2) < 20 for h in headers):
                    continue
                token = token.replace('.(', '(')
            if key == 'cambridge-maths' and scheme:
                token = token.lstrip('Q.')
            match = re.fullmatch(r'(\d{1,2})(?:[.]|\([a-ziv]+\).*)?', token)
            if not match:
                continue
            number = int(match[1])
            expected = len(result) + 1
            if number != expected:
                continue
            if scheme:
                eligible = [h for h in headers if h[3] < y and h[0] - 15 < x < h[2] + 25]
                if key in CAMBRIDGE_MATH_LAYOUTS:
                    eligible = [h for h in eligible if abs((x + right - h[0] - h[2]) / 2) < 17]
                if not eligible:
                    continue
                if key not in CAMBRIDGE_MATH_LAYOUTS and not math and not mcq and not esl and '(' not in token and number > 1:
                    if not recent or not any(abs(x+right-h[0]-h[2]) < 12 for h in eligible):
                        continue
            elif math:
                if x > 90:
                    continue
                bare = ((recent or key == "edexcel-further") and token.isdecimal() and 39 < x < 63 and y < 125
                        and index + 1 < len(document)
                        and re.search(rf'Question\s+{number}\s+continued', ' '.join(document[i].get_text()[:500] for i in range(index+1,min(len(document), index+3))), re.I))
                booklet_number = recent and row['paper'].endswith('A') and 41 < x < 45 and token.isdecimal()
                if not (token.endswith('.') or bare or booklet_number):
                    continue
            elif key in CAMBRIDGE_MATH_LAYOUTS:
                left = 40 if key == 'cambridge-maths' else 47
                right_edge = 57 if key == 'cambridge-maths' else 55
                if not left < x < right_edge or not token.isdecimal():
                    continue
            elif not 40 < x < 72:
                continue
            result[number] = (index, y)
    return result


def question_ranges(document, starts, key, scheme=False, end=None, include_fallback=True):
    values = sorted(starts.items(), key=lambda item: item[1])
    output = {}
    geometry = {}
    end = len(document) if end is None else end
    for i, (number, (start, y)) in enumerate(values):
        next_page, boundary = values[i+1][1] if i+1<len(values) else (end, 0)
        rectangles = []
        for page_number in range(start, min(next_page + 1, end)):
            page = document[page_number]
            rect = page.rect
            top_margin, bottom_margin = (20, 18) if scheme and key == 'edexcel-further' else (36, 33)
            top = max(top_margin, y-4) if page_number == start else top_margin + 2
            bottom = min(rect.height-bottom_margin, boundary-4) if page_number == next_page else rect.height-bottom_margin
            if bottom<=top+8:
                continue
            cut = fitz.Rect(33,top,rect.width-33,bottom)
            if page_number != start:
                content = page.get_text('text', clip=cut * page.derotation_matrix)
                if key in CAMBRIDGE_MATH_LAYOUTS:
                    if re.search(r'^\s*BLANK PAGE\s*$', content, re.I | re.M):
                        continue
                elif key=='physics' and not scheme and 'Copyright Acknowledgements' in content and re.search(r'\[Total:\s*\d+',content):
                    # A last question may continue on the copyright page, e.g.
                    # 0625/42 May/June 2025 Q10(b). Retain it up to the total.
                    totals=page.search_for('[Total:',clip=cut)
                    if totals:cut.y1=min(cut.y1,totals[-1].y1+8)
                elif re.search(r'BLANK PAGE|Copyright Acknowledgements', content, re.I):
                    if len(re.sub(r'BLANK PAGE|Copyright Acknowledgements', '', content, flags=re.I).strip()) < 20 or 'Copyright Acknowledgements' in content:
                        continue
                if not content.strip() and not page.get_image_info() and not page.get_drawings():
                    continue
            if scheme:
                if key in CAMBRIDGE_MATH_LAYOUTS and page_number != start:
                    for word in page.get_text('words'):
                        if word[4] == 'Question' and word[0] < 100 and word[1] < 100:
                            cut.y0 = max(cut.y0, word[3] + 2)
                    if cut.height <= 8:
                        continue
                rectangles.append([page_number + 1, list(cut)])
                continue
            if page_number not in geometry:
                geometry[page_number] = page_geometry(page)
            if key in PEARSON_LAYOUTS:
                cut = pearson_content_box(page, cut, geometry[page_number])
                if cut.height <= 2:
                    continue
            if key in CAMBRIDGE_MATH_LAYOUTS:
                # Cambridge prints registration marks near the top and bottom
                # of the page outside its working area.
                top_margin = 58.5 if page_number == start and y < 60 else 60
                cut = fitz.Rect(42, max(cut.y0, top_margin), rect.width - 42, min(cut.y1, rect.height - 52))
                for box, line in geometry[page_number][0]:
                    if line.startswith('Permission to reproduce items'):
                        cut.y1 = min(cut.y1, box.y0 - 2)
                if cut.height <= 8:
                    continue
            compact = compact_question(page, cut, geometry=geometry[page_number], pearson=key in PEARSON_LAYOUTS)
            if not compact and page_number == start and include_fallback:
                compact = [cut]
            rectangles.extend([page_number + 1, list(part)] for part in compact)
        output[number] = rectangles
    return output


def pearson_decision_sections(document):
    """Locate the question paper and its bound-in answer book in either order."""
    pages = [page.get_text() for page in document]
    book = next((i for i, text in enumerate(pages) if re.search(r'^\s*Answer Book\s*$', text, re.M)), None)
    if book is None:
        return range(1, len(document)), None
    if book:
        return range(1, book), range(book + 1, len(document))
    cover = next((i for i, text in enumerate(pages[1:], 1)
                  if 'Candidates may use any calculator' in text and 'total mark' in text.lower()), None)
    if cover is None:
        raise ValueError('decision mathematics question paper is missing')
    return range(cover + 1, len(document)), range(1, cover)


def download(folder, name, url):
    path = folder / (name+'.pdf')
    if path.exists():
        with path.open('rb') as existing:
            if existing.read(5) == b'%PDF-':
                return path
    staging = path.with_suffix('.part')
    sources = [url]
    # The Pearson archive sometimes returns an HTML landing page with HTTP 200.
    # Use the same unit, session, variant and file type on the secondary archive.
    if url.startswith('https://qualifications.pearson.com/'):
        unit, year, month, variant, kind = name.rsplit('-', 4)
        if unit in KEYS or unit == 'edexcel-further':
            code = variant.replace('FP', 'F') if unit == 'edexcel-further' else unit + ('' if variant == 'base' else variant)
            sources.append(f'https://edemat.alevelclouds.com/{year[-2:]}_{int(month):02d}_{kind.upper()}_{code}.pdf')
    for source in sources:
        response = subprocess.run(['curl','-fsSL','--retry','2','--max-time','38',source,'-o',str(staging)],capture_output=True)
        if response.returncode:
            continue
        with staging.open('rb') as downloaded:
            if downloaded.read(5) != b'%PDF-':
                continue
        staging.replace(path)
        return path
    staging.unlink(missing_ok=True)
    raise ValueError('No valid PDF returned by the archive')


def render(document, rects, folder, stem, maths=False):
    matrix = fitz.Matrix(CROP_SCALE, CROP_SCALE)
    output = []
    for segment, (page, coordinates) in enumerate(rects):
        cut = fitz.Rect(coordinates)
        name = f'{stem}-{segment}.webp'
        if maths:
            image = maths_preview(document[page-1], cut)
        else:
            pix = document[page-1].get_pixmap(matrix=matrix,clip=cut,colorspace=fitz.csGRAY,alpha=False)
            image = Image.frombytes('L', (pix.width, pix.height), pix.samples)
        bbox = image.point(INK_BOUNDS).getbbox()
        if bbox:
            image = image.crop((0, max(0, bbox[1]-7), image.width, min(image.height, bbox[3]+7)))
        elif segment:
            continue
        # Preserve anti-aliased strokes and pale graph lines with a compact grayscale palette.
        image.point(GRAYSCALE_PALETTE).save(folder/name, 'WEBP', lossless=True, method=4)
        output.append([name,image.width,image.height,page])
    return output


def build(item, cache, dest, fetch):
    key,row=item
    stem=f"{key}-{row['year']}-{row['month']}-{row['paper'] or 'base'}"
    try:
        paths=[download(cache,stem+'-'+kind,row[kind]) if fetch else cache/(stem+'-'+kind+'.pdf') for kind in ('qp','ms')]
        with fitz.open(paths[0]) as qp, fitz.open(paths[1]) as ms:
            if key == 'cambridge-maths':
                orient_cambridge_scheme(ms)
            if key == 'edexcel-further' and qp[1].rect.width < 550:
                for page in qp:
                    if page.rect.width < 550 and 594 < page.mediabox.width < 596:
                        page.set_cropbox(page.mediabox)
            decision = key == 'edexcel-further' and row['paper'].startswith('D1')
            qpages, book_pages = pearson_decision_sections(qp) if decision else (None, None)
            if key in PEARSON_LAYOUTS and row['paper'].endswith('A') and not decision:
                # Do not append the separate answer booklet to the last question.
                for i in range(1, len(qp)):
                    if re.search(r'Write the answer to Question [0-9]+ on|^Answer Book$', ' '.join(qp[i].get_text().split()), re.I) or (i>1 and 'total mark' in qp[i].get_text().lower() and 'Pearson Edexcel' in qp[i].get_text()):
                        qpages = range(1, i)
                        break
            qstarts=positions(qp,key,row,pages=qpages)
            if stem == 'M1-2024-10-base':
                # Page 22 prints a bare 7 rather than the usual 7.
                qstarts[7] = (21, next(w[1] for w in qp[21].get_text('words')
                                       if w[4]=='7' and w[0]<50 and w[1]<80))
            astarts = positions(ms, key, row, True) if key != 'edexcel-further' else {}
            if key == 'edexcel-further' or (key in KEYS and qstarts.keys() != astarts.keys()):
                alternative = pearson_scheme_positions(ms, len(qstarts), key if key in KEYS else row['paper'])
                if key == 'edexcel-further' or alternative.keys() == qstarts.keys():
                    astarts = alternative
            if stem == 'edexcel-further-2026-1-M3':
                # Q5 shares page 11 with Q4 and has no subpart prefix.
                astarts = {n: (i, next(w[1] for w in ms[i].get_text('words')
                                     if w[0]<100 and w[4]==label))
                           for n,(i,label) in enumerate([(7,'1a'), (8,'2a'), (9,'3a'), (10,'4a'),
                                                         (10,'5'), (11,'6a'), (12,'7a'), (13,'8a')], 1)}
            if stem == 'chemistry-2026-6-63':
                # The numbers in the results table are not question numbers.
                qstarts = {1:qstarts[1], 2:qstarts[2], 3:(7,64), 4:(9,64)}
            if stem in ('esl-2025-10-12','esl-2025-10-13'):
                # The illustrated fifth exercise has no text layer.
                qstarts[5] = (11, 52)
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
                minimum = 5 if key in (*PEARSON_LAYOUTS, 'economics') else (1 if row['paper'][0] in '56' else 4)
                if len(qstarts)<minimum:
                    raise ValueError('question numbering not verified')
            if row.get("additional") and key in KEYS and stem in MARKS and len(qstarts)!=len(MARKS[stem]):
                raise ValueError('Question count differs from the exam analysis')
            if key in (*CAMBRIDGE_MATH_LAYOUTS, 'edexcel-further'):
                # Some schemes put a standalone calculation in the question
                # column after the final answer. Use the numbered paper as anchor.
                astarts = {number: start for number, start in astarts.items() if number in qstarts}
                if (key == 'addmaths' and len(qstarts) < 8) or qstarts.keys() != astarts.keys():
                    raise ValueError(f'question and mark-scheme numbering differ: {list(qstarts)} / {list(astarts)}')
            qrects=question_ranges(qp,qstarts,key,end=qpages.stop if qpages is not None else None)
            booklet = {}
            if book_pages:
                book_starts = positions(qp,key,row,pages=book_pages)
                if book_starts.keys() == qstarts.keys():
                    booklet = question_ranges(qp,book_starts,key,end=book_pages.stop,include_fallback=False)
            if key == 'esl' and row['year'] >= 2025 and len(astarts)==4:
                rubric = astarts[4][0]+1
                arects = question_ranges(ms,astarts,key,True,end=rubric)
                # Writing tasks share Cambridge's content and language rubrics.
                arects[5] = arects[6] = [[i+1,[33,38,ms[i].rect.width-33,ms[i].rect.height-34]]
                                          for i in range(rubric,len(ms))]
                astarts.update({5:(rubric,38),6:(rubric,38)})
            else:
                arects=question_ranges(ms,astarts,key,True)
            if key in (*CAMBRIDGE_MATH_LAYOUTS, 'edexcel-further') and (qrects.keys() != arects.keys() or not all(qrects.values()) or not all(arects.values())):
                raise ValueError('question or answer crop is missing')
            if key in ('cs', 'physics') and (qrects.keys()!=arects.keys() or not all(qrects.values()) or not all(arects.values())):
                raise ValueError('Missing question or answer crop')
            choice_answers=answer_key(ms) if is_mcq else {}
            out=[]
            detected_marks = 0
            maths_geometry = {}
            for number,rects in qrects.items():
                if number in omitted:
                    continue
                answer=arects.get(number,[]) if number+1 in astarts or astarts.keys()==qstarts.keys() else []
                qtext='\n'.join(qp[p-1].get_text('text',clip=fitz.Rect(rect)*qp[p-1].derotation_matrix,sort=is_mcq) for p,rect in rects)
                if key in CAMBRIDGE_MATH_LAYOUTS:
                    detected_marks += sum(int(mark) for mark in re.findall(r'\[\s*(\d{1,2})\s*\]', qtext))
                topics, complete = question_scope(key, qtext, number=number, year=row['year'], mcq=is_mcq,
                                                  answer=choice_answers.get(number), paper=stem, component=row['paper'],
                                                  scheme_text='\n'.join(ms[p-1].get_text('text', clip=fitz.Rect(c)*ms[p-1].derotation_matrix)
                                                                         for p,c in answer) if key in ('addmaths', *NEW_MATH_SUBJECTS) else '')
                record={'n':number,'topics':topics,'scopeComplete':complete,'qPage':rects[0][0],'aPage':answer[0][0] if answer else 1}
                if key in KEYS:
                    # Retain vector source bounds, independent of the WebP display assets.
                    record['parts'] = []
                    # Standardize only after classification so layout never affects topics.
                    aligned = []
                    for number_in_pdf, coords in rects:
                        page_obj = qp[number_in_pdf - 1]
                        if number_in_pdf not in maths_geometry:
                            maths_geometry[number_in_pdf] = page_geometry(page_obj)
                        area = maths_cut(page_obj, fitz.Rect(coords), maths_geometry[number_in_pdf])
                        if not area.is_empty:
                            aligned.append((number_in_pdf, list(area)))
                    rects = aligned
                    for page, (left, top, right, bottom) in rects:
                        box = qp[page - 1].rect
                        crop = [left / box.width, top / box.height, (right-left) / box.width, (bottom-top) / box.height]
                        record['parts'].append([page, [round(v, 7) for v in crop]])
                if key in ('cs','physics'):
                    record['text'] = ' '.join(qtext.split())
                if is_mcq:
                    record['answer'] = choice_answers.get(number)
                if dest:
                    reference = re.search(r'\banswer book\b', re.sub(r'\s+', ' ', qtext), re.I)
                    if reference and number in booklet:
                        rects = [*rects, *booklet[number]]
                    record.update(q=render(qp,rects,dest,f'{stem}-q{number}', maths=key in KEYS),
                                  a=render(ms,answer,dest,f'{stem}-a{number}'))
                else:
                    record['a']=bool(answer)
                out.append(record)
            if key in CAMBRIDGE_MATH_LAYOUTS:
                expected = 80 if key == 'addmaths' else 75 if row['paper'][0] in '13' else 50
                if detected_marks != expected:
                    raise ValueError(f'expected all {expected} marks in question crops, found {detected_marks}')
            return key,stem,out,None
    except (ValueError,RuntimeError,IndexError,FileNotFoundError) as error:
        return key,stem,[],str(error)


def append_school_questions(bank, subject, papers, catalog):
    code, prefix = ('0478', 'CS') if subject == 'cs' else ('0625', 'PHY')
    known = {p['id'] for p in bank['papers']}
    for entry in catalog:
        year, month, variant = entry['year'], entry['month'], entry['paper']
        stem = f'{subject}-{year}-{month}-{variant}'
        session = {3:'m', 6:'s', 10:'w'}[month]
        paper_id = f'{code}_{session}{year%100:02d}-{variant}'
        if paper_id in known or not papers.get(stem):
            continue
        known.add(paper_id)
        group = 'paper' + variant[0]
        title = f'{year} 年 {month} 月 · Paper {variant}'
        bank['papers'].append(dict(entry, id=paper_id, session=session, group=group, title=title))
        for row in papers[stem]:
            n = row['n']
            def pages(kind, url):
                return [dict(pdf=entry[url], page=page, image=[file, w, h])
                        for file, w, h, page in row[kind]]
            sections = row['topics']
            bank['questions'].append(dict(
                id=f'{prefix}-{year}-{session.upper()}-{variant}-Q{n:02d}',
                paper=paper_id, year=year, session=session, group=group, number=n,
                paperType=int(variant[0]), variant=int(variant[1]),
                sections=sections, requiredSections=sections, topics=sections,
                chapters=sorted({int(section.split('.')[0]) for section in sections}),
                scopeComplete=row['scopeComplete'], searchText=row['text'],
                pages=pages('q','qp'), markSchemePages=pages('a','ms'),
                answer=row.get('answer'), verification=f'{code}/{variant} · {year} 年 {month} 月'))


def prepare_school_practice(dist, grouped, catalog):
    data = dist / 'data'
    for subject in ('physics', 'cs'):
        bank = json.loads((data / f'{subject}-question-bank.json').read_text())
        if subject == 'physics' and not all('requiredSections' in question for question in bank['questions']):
            raise ValueError('Physics practice scope must be prepared before publishing the practice catalogue')
        append_school_questions(bank, subject, grouped[subject], catalog[subject])
        editions = json.loads((data/'extra-downloads.json').read_text())
        for paper in bank['papers']:
            month = {'m': 3, 's': 6, 'w': 10}[paper['session']]
            stem = f"{subject}-{paper['year']}-{month}-{paper['paper']}"
            if editions.get(stem, {}).get('printPdf'):
                paper.update(editions[stem])
        search = {question['id']: question.pop('searchText') for question in bank['questions']}
        for name, content in [('practice', bank), ('practice-search', search)]:
            path = data / f'{subject}-{name}.json'
            path.write_text(json.dumps(content, ensure_ascii=False, separators=(',', ':')) + '\n')
        print(f"Prepared {len(search)} {subject} questions and a separate search index", flush=True)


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
        catalog.update(json.loads((DIST/'data/ial-papers.json').read_text()))
        for key, entries in json.loads((DIST/'data/archive-supplement.json').read_text()).items():
            catalog.setdefault(key, []).extend(dict(entry, additional=True) for entry in entries)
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
        workers=max(1,min(8,len(os.sched_getaffinity(0))))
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
            if args.output.resolve() == DIST.resolve():
                build_print_copies(DIST, cache, downloads, download)
                build_other_copies(DIST, cache, downloads, catalog, workers)
            (args.output/'data/extra-downloads.json').write_text(json.dumps(downloads, separators=(',', ':'))+'\n')
            if args.output.resolve() == DIST.resolve():
                compact_legacy(DIST)
                migrate_physics(DIST)
                prepare_practice_previews(DIST, workers)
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
                if key in ('cs', 'physics'):
                    continue
                (args.output/f'data/extra-practice-{key}.json').write_text(json.dumps(papers,separators=(',',':'))+'\n')
        if assets and args.output.resolve() == DIST.resolve():
            prepare_school_practice(DIST, grouped, catalog)
            subprocess.run(['node','scripts/build-practice-packs.mjs'],cwd=ROOT,check=True)


if __name__=='__main__':
    main()
