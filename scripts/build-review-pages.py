"""Index only unambiguous original pages retained in the paper-saving copies."""
from pathlib import Path
from collections import defaultdict
import json
import fitz

dist = Path(__file__).resolve().parents[1] / 'dist'


def read(name):
    return json.loads((dist / 'data' / (name + '.json')).read_text())


def signatures(pdf):
    # print_maths selects existing PDF pages without changing their contents.
    # Compare decoded drawing commands, independent of PDF compression and IDs.
    import hashlib
    with fitz.open(pdf) as doc:
        return [hashlib.sha256(p.read_contents()).digest() for p in doc]


def match_pages(original, reduced):
    src = signatures(original)
    dst = signatures(reduced)
    positions = defaultdict(list)
    for index, data in enumerate(dst, 1):
        positions[data].append(index)
    return {i: positions[data][0] for i, data in enumerate(src, 1)
            if len(positions[data]) == 1 and src.count(data) == 1}


def build():
    files, marks = read('extra-downloads'), read('exam-analysis')
    layout, bank = read('past-layout')['questions'], read('past-bank')
    questions = defaultdict(dict)
    sources = {}
    for paper in read('paper-archive')['papers']:
        key = '-'.join(map(str, [paper['stage'], paper['year'], paper['month'], paper['variant'] or 'base']))
        sources[key] = paper['pdf']
    for q in bank['questions']:
        key = '-'.join(map(str, [q['stage'], q['year'], q['month'], q.get('variant') or 'base']))
        pages = layout.get(q['id']) or q['pages']
        if pages:
            questions[key][int(q['number'])] = pages[0]['page']
    for unit in ('P1', 'P2', 'P3', 'P4', 'S1', 'M1'):
        name = 'extra-practice-' + unit
        if not (dist / 'data' / (name + '.json')).is_file():
            continue
        for key, rows in read(name).items():
            for q in rows:
                questions[key][int(q['n'])] = q.get('qPage')
    result = {}
    for key, rows in marks.items():
        row = files.get(key, {})
        source = sources.get(key) or row.get('downloadQp')
        reduced = row.get('printPdf')
        original = [questions[key].get(i+1) for i in range(len(rows))]
        if not source or not (dist / source).is_file():
            print('No local original:', key)
            continue
        entry = result[key] = {'original': original}
        if reduced and (dist / reduced).is_file():
            mapping = match_pages(dist / source, dist / reduced)
            entry['print'] = [mapping.get(number) for number in original]
    total = sum(map(len, marks.values()))
    copies = sum('print' in row for row in result.values())
    indexed = sum(sum(bool(page) for page in row.get('print', [])) for row in result.values())
    print(f'Paper review: {copies}/{len(marks)} print copies, {indexed}/{total} confirmed question links')
    (dist / 'data' / 'review-pages.json').write_text(json.dumps(result, separators=(',', ':')))


if __name__ == '__main__':
    build()
