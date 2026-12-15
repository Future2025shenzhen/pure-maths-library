"""Tighten question crops against the original page geometry."""
from collections import defaultdict
import re

import fitz

ANSWER_RULE = re.compile(r'[_.·…–— \-]{8,}')
PAGE_LABEL = re.compile(
    r'Question\s+\d+\s+continued|BLANK PAGE|\[?Turn over\]?|'
    r'Question\s+\d+\s+is printed on the next page\.?|'
    r'DO NOT WRITE IN THIS AREA|Leave\s*blank|\*[A-Z0-9]{8,}\*', re.I
)


def trim_paper_total(cut, geometry):
    # Match the closing banner only. Keep each part's mark and all working diagrams.
    for box, text in geometry[0]:
        if re.search(r'\bTOTAL\s+(?:MARKS?\s+)?FOR\s+(?:THIS\s+)?PAPER\b', text, re.I):
            cut.y1 = min(cut.y1, box.y0 - 1)
    return cut


def pearson_content_box(page, cut, geometry):
    """Keep the working area inside the printed Pearson form."""
    left, right = 38, page.rect.width - 38
    for box in geometry[1]:
        if box.width > 2 or box.height < page.rect.height * .77:
            continue
        if 60 < box.x0 < 80:
            left = max(left, box.x1 + 1)
        if page.rect.width - 80 < box.x0 < page.rect.width - 60:
            right = min(right, box.x0 - 1)
    return trim_paper_total(fitz.Rect(max(cut.x0, left), cut.y0, min(cut.x1, right), min(cut.y1, 792)), geometry)


def compact_question(page, cut, *, geometry=None, pearson=False):
    """Return bands of printed content with writing-space gaps removed."""
    if geometry is None:
        geometry = page_geometry(page)
    lines, drawings, pictures = geometry
    bands = []
    rules = []
    for box, value in lines:
        if box.x1 <= cut.x0 or box.x0 >= cut.x1 or box.y0 < cut.y0 - 2 or box.y1 > cut.y1 + 2:
            continue
        if ANSWER_RULE.fullmatch(value) or PAGE_LABEL.fullmatch(value):
            continue
        if pearson and re.fullmatch(r'Leave|blank|Q\d+|\(?Total(?: for Question \d+ is)? \d+ marks?\)?',
                                    value, re.I):
            continue
        bands.append((box.y0, box.y1))
    for box in drawings:
        if box.x1 < cut.x0 or box.x0 > cut.x1 or box.y1 < cut.y0 or box.y0 > cut.y1:
            continue
        # Borders and shaded margin bars span the page, including other questions.
        if box.height > page.rect.height * .77 and (box.width < 20 or box.width > cut.width * .9):
            continue
        if pearson and box.width > cut.width * .92 and box.height < 15 and box.y0 > 760:
            continue
        if box.height <= 1 and box.width > cut.width * .40:
            rules.append(box)
        else:
            bands.append((box.y0, box.y1))
    for box in pictures:
        if box.intersects(cut):
            bands.append((box.y0, box.y1))

    # A horizontal line by itself can be an axis, a table or a diagram.
    # Only discard repeated wide rules of matching width and regular spacing.
    rule_groups = defaultdict(list)
    for box in rules:
        rule_groups[(round(box.x0 / 4), round(box.x1 / 4))].append(box)
    protected = [(a, b) for a, b in bands if b - a > 3]
    for group in rule_groups.values():
        group.sort(key=lambda box: box.y0)
        writing = set()
        for i, (a, b, c) in enumerate(zip(group, group[1:], group[2:])):
            if 10 <= b.y0 - a.y0 <= 32 and abs((b.y0 - a.y0) - (c.y0 - b.y0)) < 2:
                writing.update((i, i + 1, i + 2))
        # Pearson can leave one or two isolated answer rules near the end of
        # a page. A printed graph also has vertical lines or nearby labels.
        bands.extend((box.y0, box.y1) for i, box in enumerate(group)
                     if i not in writing and (not pearson or
                        any(top - 3 <= box.y0 <= bottom + 3 for top, bottom in protected)))
    merged = []
    for top, bottom in sorted(bands):
        if merged and top - merged[-1][1] < 44:
            merged[-1][1] = max(merged[-1][1], bottom)
        else:
            merged.append([top, bottom])
    return [
        fitz.Rect(cut.x0, max(cut.y0, top - 8), cut.x1, min(cut.y1, bottom + 8))
        for top, bottom in merged
        if min(cut.y1, bottom + 8) - max(cut.y0, top - 8) > 8
    ]


def page_geometry(page):
    rotation = page.rotation_matrix
    lines = defaultdict(list)
    for word in page.get_text('words'):
        lines[word[5:7]].append(word)
    text = []
    for line in lines.values():
        # PDF producers can tag dots after a prompt as part of the same text line.
        words = [word for word in line if not ANSWER_RULE.fullmatch(word[4])]
        if words:
            box = fitz.Rect(words[0][:4])
            for word in words[1:]:
                box |= fitz.Rect(word[:4])
            text.append((box * rotation, ' '.join(word[4] for word in words).strip()))
    drawings = [drawing['rect'] * rotation for drawing in page.get_drawings() if not drawing['rect'].is_infinite]
    pictures = [fitz.Rect(image['bbox']) * rotation for image in page.get_image_info()]
    return text, drawings, pictures


def compact_legacy(dist):
    """Update existing coordinates for the deployed math, physics and CS banks."""
    import json

    data = dist / 'data'
    layout_path = data / 'past-layout.json'
    layout = json.loads(layout_path.read_text())
    math = json.loads((data / 'past-bank.json').read_text())
    paths = {paper['id']: paper['pdf'] for paper in math['papers']}
    math_sources = set(paths.values())
    files = defaultdict(list)
    targets = []

    jobs = [(layout_path, layout, [
        (layout['questions'], question['id'], layout['questions'].get(question['id'], question['pages']),
         paths[question['paper']]) for question in math['questions']
    ])]
    for subject in ('physics', 'cs'):
        path = data / f'{subject}-question-bank.json'
        content = json.loads(path.read_text())
        jobs.append((path, content, [
            (question, 'pages', question['pages'], None) for question in content['questions']
        ]))
    for _, _, questions in jobs:
        for target, key, replacements, source in questions:
            segments = [[original] for original in replacements]
            targets.append((target, key, segments, replacements))
            for index, original in enumerate(replacements):
                pdf = original.get('pdf', source)
                if pdf and original.get('crop'):
                    files[pdf].append((segments, index, original))

    changed = 0
    for name, crops in files.items():
        path = dist / name
        if not path.is_file():
            continue
        with fitz.open(path) as document:
            geometry = {}
            for segments, index, original in crops:
                page_number = original['page'] - 1
                if page_number >= len(document):
                    continue
                page = document[page_number]
                if page_number not in geometry:
                    geometry[page_number] = page_geometry(page)
                width, height = page.rect.width, page.rect.height
                x, y, w, h = original['crop']
                cut = fitz.Rect(x * width, y * height, (x + w) * width, (y + h) * height)
                if name in math_sources:
                    trim_paper_total(cut, geometry[page_number])
                    if cut.height < 2:
                        segments[index] = []
                        continue
                    if cut.y1 < (y+h)*height:
                        segments[index] = [{**original, 'crop': [x, y, w, round(cut.height/height, 6)]}]
                bands = compact_question(page, cut, geometry=geometry[page_number])
                if not bands:
                    # An empty continuation is removable if the question retains another segment.
                    segments[index] = []
                elif cut.height - sum(band.height for band in bands) > 30:
                    segments[index] = [
                        {**original, 'crop': [x, round(band.y0 / height, 6), w, round(band.height / height, 6)]}
                        for band in bands
                    ]
    for target, key, segments, originals in targets:
        compact = [segment for group in segments for segment in group]
        if compact and compact != originals:
            target[key] = compact
            changed += 1
    for path, content, _ in jobs:
        path.write_text(json.dumps(content, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f'Compacted {changed} existing maths, physics and computer science questions', flush=True)
