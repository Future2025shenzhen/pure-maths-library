"""Collect catalogued 2019–June 2025 question-paper and mark-scheme pairs."""
import html
import json
import re
import subprocess
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

QUALIFIED = 'https://qualifiedquest.com/past-papers/igcse-o-level/'
ADD_MATHS_SOURCE = 'https://pastpapers.papacambridge.com/directories/CAIE/CAIE-pastpapers/upload/'
TUITIONAL = 'https://tuitionaledu.com/past-papers/cambridge-igcse/'
CAMBRIDGE = {
    'chemistry': ('0620', 'chemistry-0620'),
    'biology': ('0610', 'biology-0610'),
    'economics': ('0455', 'economics-0455'),
    'addmaths': ('0606', 'mathematics-additional-0606'),
    'esl': ('0510', 'english-second-language-speaking-endorsement-0510'),
}
MATHS = {'P4': 'WMA14', 'S1': 'WST01', 'M1': 'WME01'}
MONTHS = {'m': 3, 's': 6, 'w': 10, 'January': 1, 'June': 6, 'October': 10}
CLOUD = 'https://alevelclouds.com/past-papers/Edexcel/maths/'
BEYOND = 'https://thebeyondtutors.com/past-papers/ial/maths/edexcel/'


def fetch(url):
    return subprocess.check_output(['curl', '-fsSL', '--retry', '2', '--max-time', '30', url]).decode()


def in_range(year, month):
    return 2019 <= year and (year, month) <= (2025, 6)


def cambridge_papers(subject, code, texts):
    entries = {}
    for text in texts:
        for url in re.findall(r'https://[^"\s<>]+?\.pdf', html.unescape(text)):
            parts = urlsplit(url)
            if parts.hostname not in {'cdn.qualifiedquest.com', 'papers.xtremepape.rs', 'pastpapers.papacambridge.com'}:
                continue
            match = re.fullmatch(code + r'_([msw])(\d\d)_(qp|ms|in)_([1-6][1-3])\.pdf', parts.path.split('/')[-1])
            if not match:
                continue
            series, yy, kind, paper = match.groups()
            year, month = 2000 + int(yy), MONTHS[series]
            if not in_range(year, month):
                continue
            if subject == 'esl' and paper[0] not in ('12' if year < 2024 else '1'):
                continue
            if subject in {'economics', 'addmaths'} and paper[0] not in '12':
                continue
            entries.setdefault((year, month, paper), {}).setdefault(kind, url)
    return paired(entries)


def paired(entries):
    pairs = []
    for (year, month, paper), links in sorted(entries.items(), key=lambda x: (-x[0][0], -x[0][1], x[0][2])):
        if {'qp', 'ms'} <= links.keys():
            record = dict(year=year, month=month, paper=paper, qp=links['qp'], ms=links['ms'])
            if 'in' in links:
                record['insert'] = links['in']
            pairs.append(record)
    return pairs


class PearsonPairs(HTMLParser):
    def __init__(self):
        super().__init__()
        self.pairs = {}

    def handle_starttag(self, tag, attrs):
        if tag != 'a':
            return
        link = urlsplit(dict(attrs).get('href', ''))
        if link.hostname != 'www.notenix.com':
            return
        query = {key: values[0] for key, values in parse_qs(link.query).items()}
        if not {'qp', 'ms', 'series', 'code'} <= query.keys():
            return
        code = re.fullmatch(r'(WMA14|WME01|WST01)-01([AR]?)', query['code'])
        series = re.fullmatch(r'(January|June|October) (\d{4})', query['series'])
        if not code or not series:
            return
        name, variant = code.groups()
        month, year = MONTHS[series[1]], int(series[2])
        if in_range(year, month) and all(urlsplit(query[k]).hostname == 'qualifications.pearson.com'
                                         and re.match(rf'{name}[-_]01{variant}[-_]', urlsplit(query[k]).path.split('/')[-1], re.I)
                                         for k in ('qp', 'ms')):
            self.pairs[name, year, month, variant] = {k: query[k].replace(' ', '%20') for k in ('qp', 'ms')}


def maths_papers(cloud, beyond):
    parser = PearsonPairs()
    parser.feed(beyond)
    by_unit = {unit: {} for unit in MATHS}
    for match in re.finditer(r'https://edemat\.alevelclouds\.com/(\d\d)_(\d\d)_(QP|MS)_(P4|S1|M1)([AR]?)\.pdf', cloud):
        yy, mm, kind, unit, variant = match.groups()
        year, month = 2000 + int(yy), int(mm)
        if in_range(year, month):
            by_unit[unit].setdefault((year, month, variant), {})[kind.lower()] = match[0]
    for (code, year, month, variant), pair in parser.pairs.items():
        unit = next(unit for unit, value in MATHS.items() if value == code)
        by_unit[unit][year, month, variant] = pair
    return {unit: paired(entries) for unit, entries in by_unit.items()}


def main():
    jobs = [CLOUD, BEYOND]
    for subject, (code, slug) in CAMBRIDGE.items():
        jobs.append(QUALIFIED + slug + '/')
        if subject not in {'esl', 'addmaths'}:
            jobs.append(TUITIONAL + slug)
    with ThreadPoolExecutor() as pool:
        pages = dict(zip(jobs, pool.map(fetch, jobs)))
    catalog = maths_papers(pages[CLOUD], pages[BEYOND])
    for subject, (code, slug) in CAMBRIDGE.items():
        texts = [pages[QUALIFIED + slug + '/']]
        if subject not in {'esl', 'addmaths'}:
            texts.append(pages[TUITIONAL + slug])
        if subject == 'addmaths':
            # QualifiedQuest's list has the June 2023 mark scheme but omits this question paper.
            texts.append(' '.join(ADD_MATHS_SOURCE + f'0606_s23_{kind}_22.pdf' for kind in ('qp','ms')))
        catalog[subject] = cambridge_papers(subject, code, texts)
    assert all(catalog.values())
    output = Path(__file__).resolve().parents[1] / 'dist/data/extra-papers.json'
    output.write_text(json.dumps(catalog, ensure_ascii=False, separators=(',', ':')) + '\n')
    print({key: len(rows) for key, rows in catalog.items()})


if __name__ == '__main__':
    main()
