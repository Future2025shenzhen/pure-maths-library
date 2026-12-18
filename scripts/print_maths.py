"""Make paper-saving copies of Edexcel IAL maths papers, preserving PDF artwork."""
from concurrent.futures import ThreadPoolExecutor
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


def has_artwork(page):
    interior = fitz.Rect(66, 90, 508, 728)
    for image in page.get_image_info():
        if interior.intersects(image['bbox']):
            return True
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


def print_copy(source, target, sheets=None):
    with fitz.open(source) as document:
        if sheets is not None:
            sheets.update(answer_sheets(document))
        keep = [0]
        needs_space = set()
        answer_pages = {}
        booklet = False
        for index in range(1, len(document)):
            page = document[index]
            text, bottom = page_contents(page)
            if index > 2 and 'Please check the examination details below' in text:
                booklet = True
                continue
            # A few booklet headers start just outside the left text margin.
            end_note = booklet and re.match(r'(\d+) continued is the end of Question ', text)
            if (ANSWER.fullmatch(text) or end_note or text == 'BLANK PAGE') and not has_artwork(page):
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
        # Preserve Pearson's original page order, including graph paper and
        # spare grids. Never create, draw on or duplicate an answer sheet.
        selected = sorted(keep + [answer_pages[n] for n in needs_space if n in answer_pages])
        document.select(selected)
        document.save(target, garbage=2, deflate=True)
        return selected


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
            path = f'assets/extra-papers/{stem}-print-original.pdf'
            print_copy(source, dist / path, sheets.setdefault(stem, {}))
            downloads.setdefault(stem, {})['printPdf'] = path

    (dist / 'data' / 'answer-sheets.json').write_text(json.dumps(sheets, separators=(',', ':')))
