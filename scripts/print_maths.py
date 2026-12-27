"""Make paper-saving copies of Edexcel IAL maths papers, preserving PDF artwork."""
from concurrent.futures import ThreadPoolExecutor, ProcessPoolExecutor
import json
import re

import fitz
from question_crops import maths_window, MATH_WIDTH


UNITS = ('P1', 'P2', 'P3', 'P4', 'M1', 'S1')
# Match only known Pearson answer-space furniture. Unrecognized text stays.
ANSWER = re.compile(
    r'Question \d+ (?:continued|Write the answer to Question \d+ on these \d+ pages\.?)'
    r'(?: This is the end of Question \d+ answer space\. Please turn the page for Question \d+ answer space\.)?'
    r'(?: \(Total (?:for Question \d+ is )?\d+ marks?\)| TOTAL FOR PAPER(?: IS|:) \d+ MARKS(?: END)?)*'
)


def page_contents(page):
    # Exclude margin instructions, barcodes and writing rules, not the marks
    # beside each part. The latter give the bottom of even a typeset equation.
    words = [word for word in page.get_text('words')
             if 40 < word[0] < 520 and 38 < word[1] < 778
             and not re.fullmatch(r'[_.…]+', word[4])]
    text = ' '.join(word[4] for word in words)
    bottom = max((word[3] for word in words), default=0)
    return text, bottom


def only_rules(page, interior):
    # A ruled sheet may contain thin horizontal dotted lines. Any vertical
    # stroke / non-rule run is protected, including faint coordinate grids.
    scan = page.get_pixmap(colorspace=fitz.csGRAY, clip=interior, alpha=False)
    rows = scan.samples
    if scan.width < 390 or scan.height < 520:
        return False
    streak = 0
    for offset in range(0, len(rows), scan.stride):
        row = rows[offset:offset+scan.width]
        ink = row.translate(bytes([1]*230 + [0]*26))
        if ink.count(1) < 2:
            streak = 0
            continue
        streak += 1
        if streak > 3 or ink.find(1) > 65 or ink.rfind(1) < scan.width - 65:
            return False
    return True


def has_artwork(page, watermarked=False):
    interior = fitz.Rect(66, 90, 508, 728)
    for image in page.get_image_info():
        if interior.intersects(image['bbox']):
            # Some third-party PDFs add a translucent page-sized watermark.
            # Inspect its actual ink rather than counting the watermark as a
            # graph. Never use this for a page containing a question.
            return not watermarked or not only_rules(page, interior)
    # Textless grid paper and axes must survive even on an answer-only page.
    dividers = 0
    for path in page.get_drawings():
        box = path['rect']
        if box.contains(interior):  # the outside page frame
            continue
        if not interior.intersects(box + (-1, -1, 1, 1)):
            continue
        if box.height < 1 and box.width > 500 and box.y0 > 600:
            dividers += 1
            continue
        return True
    return dividers > 1


def answer_sheets(document):
    # Page numbers are one-based and refer to the unmodified question PDF.
    rows = {'column': MATH_WIDTH, 'windows': {}}
    for i in range(1, len(document)):
        # The worker reuses the same frame-free interior for full answer pages.
        rows['windows'][i + 1] = [round(v, 4) for v in maths_window(document[i])]
        text = ' '.join(document[i].get_text().split())[:420]
        entry = re.search(r'\bQuestion\s+(\d{1,2})\s+(continued|Write the answer to Question)\b', text, re.I)
        if not entry:
            continue
        number, label = entry.groups()
        item = rows.setdefault(number, {'pages': []})
        if label.lower().startswith('write'):
            item['book'] = True
        item['pages'].append(i + 1)
    return rows


def write_space(document, number, position):
    page = document.new_page(pno=position, width=595.28, height=841.89)
    page.insert_text((46, 48), f'Question {number}', fontsize=14, fontname='hebo')
    page.insert_text((410, 48), 'Pure Practice    /    Working', fontsize=10, color=(.3, .34, .4))
    rules = page.new_shape()
    for y in range(83, 798, 24):
        rules.draw_line((46, y), (549, y))
    rules.finish(width=.4, color=(.74, .77, .81))
    rules.commit()


def print_copy(source, target, sheets=None, *, regional=False, expected=0, info=None, watermarked=False):
    with fitz.open(source) as document:
        if sheets is not None:
            sheets.update(answer_sheets(document))
        keep = [0]
        needs_space = set()
        answer_pages = {}
        booklet = False
        observed = set()
        starts = {}
        for i in range(1, len(document)):
            text = ' '.join(document[i].get_text().split())
            for n in re.findall(r'(?:Total for Question|Write the answer to Question) (\d{1,2})\b', text, re.I):
                if 0 < int(n) <= 30:
                    observed.add(int(n))
            for x, y, _, _, word, *_ in document[i].get_text('words'):
                if x < 86 and 28 < y < 740 and re.fullmatch(r'[1-9]\d?[.:]', word):
                    n = int(word[:-1])
                    if n == len(starts) + 1:
                        starts[n] = i
        if not expected:
            expected = max(max(observed, default=0), len(starts))

        for index in range(1, len(document)):
            page = document[index]
            text, bottom = page_contents(page)
            full = ' '.join(page.get_text().split())
            if index > 2 and ('Please check the examination details below' in text or
                              ('Pearson Edexcel' in full and 'Answer Book' in full and 'Total Mark' in full)):

                booklet = True
                continue
            # A few booklet headers start just outside the left text margin.
            end_note = booklet and re.match(r'(\d+) continued is the end of Question ', text)
            if re.search(r'Write the answer to Question [0-9]+ on', full):
                booklet = True
            # Some headers start outside the printable column.
            if booklet and re.match(r'^\d+ (?:continued|Write the answer to Question)', text):
                text = 'Question ' + text
            if (ANSWER.fullmatch(text) or end_note or text == 'BLANK PAGE') and not has_artwork(page, watermarked):
                if text != 'BLANK PAGE':
                    number = int(re.search(r'\d+', text)[0])
                    answer_pages.setdefault(number, index)
                continue
            keep.append(index)
            question = re.match(r'\d+[.:] ', text) or re.search(r'\(\d{1,2}\)', text)
            if booklet or not question or bottom <= page.rect.height / 2:
                continue
            # Separate question booklets can put several questions on a page.
            # Match the last question to its own answer sheet, not the next
            # physical page, which may contain a different question.
            totals = re.findall(r'Total for Question (\d+) is', text)
            if totals:
                needs_space.add(int(totals[-1]))
                continue
            header = re.match(r'(?:Answer .*?provided\. |Question )?(\d+)(?:[.:]| )', text)
            if header:
                needs_space.add(int(header[1]))
            elif index + 1 < len(document):
                # Some question numbers are printed outside the text margin.
                following, _ = page_contents(document[index + 1])
                continuation = re.match(r'Question (\d+) continued', following)
                if continuation:
                    needs_space.add(int(continuation[1]))
        if len(keep) < 2:
            raise ValueError(f'No printable questions in {source}')
        # Keep all question artwork in original order. For regional variants,
        # retain a whole answer leaf even when the question itself is short.
        one_each = regional or booklet
        if one_each and not expected:
            raise ValueError('No reliable question count')
        wanted = set(range(1, expected+1)) if one_each else needs_space
        chosen = {n: answer_pages[n] for n in wanted if n in answer_pages}
        selected = sorted(set(keep).union(chosen.values()))
        document.select(selected)
        order = selected[:]
        if one_each:
            # Preserve real gridded sheets as well as the dedicated working
            # page. A missing lined sheet is replaced by a named A4 page.
            for n in sorted(wanted - chosen.keys(), reverse=True):
                later = [v for q, v in chosen.items() if q > n] if booklet else [
                    v for q, v in starts.items() if q > n]
                pos = next((i for i, old in enumerate(order)
                            if old is not None and later and old >= min(later)), len(order))
                if pos == len(order):
                    while pos and order[pos-1] is None:
                        pos -= 1
                write_space(document, n, pos)
                order.insert(pos, None)
        if info is not None:
            info['printPages'] = {str(old+1): i+1 for i, old in enumerate(order) if old is not None}
            if one_each:
                info['workingPages'] = expected
            if len(document) != len(keep) + (expected if one_each else len(chosen)):
                raise ValueError('Unexpected answer page count')
        document.save(target, garbage=2, deflate=True)
        return selected


def two_up(source, target):
    # Two intact, unscaled-in-aspect source pages per landscape A4 sheet.
    # Keep the diagram, instructions and answer regions together, even if
    # there is no text layer. The original remains available for 1:1 use.
    with fitz.open(source) as original, fitz.open() as out:
        if not len(original) or original.needs_pass:
            raise ValueError('Unreadable PDF')
        for i, src in enumerate(original):
            if i % 2 == 0:
                page = out.new_page(width=842, height=595)
            x = 11 + i % 2 * 416
            if src.get_contents():
                page.show_pdf_page(fitz.Rect(x, 10, x+404, 585), original, i)
        assert len(out) == (len(original)+1)//2
        out.save(target, garbage=3, deflate=True, use_objstms=1)


def other_print_job(job):
    stem, source, target, pearson, regional = job
    fields = {}
    try:
        if pearson:
            print_copy(source, target, regional=regional, info=fields)
        else:
            two_up(source, target)
            fields['twoUp'] = True
        return stem, fields
    except Exception as exc:
        target.unlink(missing_ok=True)
        print('Print unavailable:', stem, str(exc)[:100], flush=True)
        return stem, None


def build_other_copies(dist, cache, downloads, catalog, workers):
    # Reuse the PDFs already checked out by the question builder, including
    # local school papers. Do not add unpublished components.
    local = {}
    manifest = json.loads((dist/'data/igcse-online-files.json').read_text())
    for f in manifest['files']:
        if f['type'] != 'qp' or not f.get('paper'):
            continue
        if f['subject'] == 'physics' and str(f['paper'])[0] not in '246':
            continue
        month = {'m':3, 's':6, 'w':10}[f['session']]
        local[f"{f['subject']}-{f['year']}-{month}-{f['paper']}"] = dist / f['path']
    for key, rows in catalog.items():
        if key in UNITS:
            continue
        for row in rows:
            stem = f"{key}-{row['year']}-{row['month']}-{row['paper'] or 'base'}"
            local.setdefault(stem, cache / (stem + '-qp.pdf'))
    jobs = []
    for stem, source in local.items():
        if not source.is_file():
            print('No print source:', stem, flush=True)
            continue
        target = dist / 'assets' / 'extra-papers' / (stem + '-print-v2.pdf')
        jobs.append((stem, source, target, stem.startswith('edexcel-further-'), stem.endswith(('A','R'))))
    count = 0
    with ProcessPoolExecutor(max_workers=workers) as pool:
        for stem, fields in pool.map(other_print_job, jobs, chunksize=4):
            if fields is not None:
                downloads.setdefault(stem, {}).update(fields, printPdf=f'assets/extra-papers/{stem}-print-v2.pdf')
                count += 1
    print('Additional paper-saving copies:', count, '/', len(local), flush=True)


def build_print_copies(dist, cache, downloads, download):
    def read(name):
        return json.loads((dist / 'data' / name).read_text())

    sources = {}
    for row in read('paper-archive.json')['papers']:
        stem = f"{row['stage']}-{row['year']}-{row['month']}-{row['variant'] or 'base'}"
        sources[stem] = dist / row['pdf']
    for catalog in (read('extra-papers.json'), read('archive-supplement.json')):
        for unit in UNITS:
            for row in catalog.get(unit, []):
                stem = f"{unit}-{row['year']}-{row['month']}-{row['paper'] or 'base'}"
                sources[stem] = row['qp']

    # Provisional papers have no official solutions. Include only the question
    # paper in the print pipeline and leave scoring/analysis catalogues alone.
    provisional = read('provisional-papers.json')
    for unit, rows in provisional.items():
        for row in rows:
            stem = f"{unit}-{row['year']}-{row['month']}-{row['paper'] or 'base'}"
            sources.setdefault(stem, row['qp'])
    marks = read('exam-analysis.json')

    def get_source(item):
        stem, source = item
        if isinstance(source, str):
            try:
                source = download(cache, stem + '-qp', source)
            except ValueError as error:
                print(stem, 'print copy unavailable:', error, flush=True)
                return stem, None
        return stem, source

    sheets = {}
    with ThreadPoolExecutor(max_workers=6) as pool:
        for stem, source in pool.map(get_source, sources.items()):
            if source is None:
                continue
            path = f'assets/extra-papers/{stem}-print-v2.pdf'
            fields = {}
            try:
                print_copy(source, dist / path, sheets.setdefault(stem, {}) if stem in marks else None,
                           regional=stem.endswith(('-A', '-R')), expected=len(marks.get(stem, [])), info=fields, watermarked=stem not in marks)
            except Exception as exc:
                if stem in marks:
                    raise
                print('Provisional print unavailable:', stem, str(exc)[:100], flush=True)
                continue
            downloads.setdefault(stem, {}).update(fields, printPdf=path)

    for stem, qs in marks.items():
        if stem.endswith(('-A', '-R')) and downloads.get(stem, {}).get('workingPages') != len(qs):
            raise ValueError('Check regional working space: ' + stem)
    print('IAL print copies:', sum('printPdf' in downloads.get(k, {}) for k in sources), '/', len(sources),
          'regional/booklet answer sheets:', sum(row.get('workingPages', 0) for row in downloads.values()), flush=True)

    (dist / 'data' / 'answer-sheets.json').write_text(json.dumps(sheets, separators=(',', ':')))
