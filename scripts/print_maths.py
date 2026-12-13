"""Make paper-saving copies of Edexcel IAL maths papers, preserving PDF artwork."""
from concurrent.futures import ThreadPoolExecutor
import json
import re

import fitz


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


def print_copy(source, target):
    with fitz.open(source) as document:
        keep = [0]
        answer_after = []
        booklet = False
        for index in range(1, len(document)):
            page = document[index]
            text, bottom = page_contents(page)
            if index > 2 and 'Please check the examination details below' in text:
                booklet = True
                continue
            # A few booklet headers start just outside the left text margin.
            end_note = booklet and re.match(r'\d+ continued is the end of Question ', text)
            if (ANSWER.fullmatch(text) or end_note or text == 'BLANK PAGE') and not has_artwork(page):
                continue
            keep.append(index)
            # Separate booklets can have several questions on one sheet.
            # Give the whole sheet a single writing page immediately after it.
            # A continuation containing only a diagram is already writing space.
            question = re.match(r'\d+[.:] ', text) or re.search(r'\(\d{1,2}\)', text)
            if not booklet and question and bottom > page.rect.height / 2:
                answer_after.append((len(keep), index + 1))
        if len(keep) < 2:
            raise ValueError(f'No printable questions in {source}')
        document.select(keep)
        for position, original_page in reversed(answer_after):
            size = document[position - 1].rect
            sheet = document.new_page(pno=position, width=size.width, height=size.height)
            sheet.insert_text((40, 39), f'Working space  /  PDF page {original_page}',
                              fontsize=10, color=(.35, .35, .35))
            rules = sheet.new_shape()
            for y in range(68, int(size.height) - 32, 23):
                rules.draw_line((40, y), (size.width - 40, y))
            rules.finish(width=.45, color=(.72, .72, .72))
            rules.commit()
        document.save(target, garbage=2, deflate=True)
        return keep, answer_after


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

    with ThreadPoolExecutor(max_workers=6) as pool:
        for stem, source in pool.map(get_source, sources.items()):
            if source is None:
                continue
            path = f'assets/extra-papers/{stem}-print.pdf'
            print_copy(source, dist / path)
            downloads.setdefault(stem, {})['printPdf'] = path
