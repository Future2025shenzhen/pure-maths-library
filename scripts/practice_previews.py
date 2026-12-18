"""Publish lightweight images of the same PDF crop used in each practice card."""
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from functools import partial
from hashlib import blake2s
import json
from pathlib import Path

import fitz
from PIL import Image
from question_crops import maths_preview

GRAY_LEVELS = [round(level / 17) * 17 for level in range(256)]


def render_paper(batch, dist, output):
    source, crops = batch
    path = dist / source
    if not path.is_file():
        return {}
    previews = {}
    with fitz.open(path) as pdf:
        for key, (number, crop, is_maths) in crops.items():
            if not 1 <= number <= len(pdf):
                continue
            page = pdf[number - 1]
            bounds = page.rect
            x, y, w, h = crop
            box = fitz.Rect(x * bounds.width, y * bounds.height,
                            (x + w) * bounds.width, (y + h) * bounds.height) & bounds
            if box.is_empty:
                continue
            if is_maths:
                img = maths_preview(page, box)
            else:
                scale = min(1320 / box.width, (2_600_000 / box.get_area()) ** .5)
                pix = page.get_pixmap(matrix=fitz.Matrix(scale, scale), clip=box, colorspace=fitz.csGRAY)
                img = Image.frombytes('L', (pix.width, pix.height), pix.samples)
            img.point(GRAY_LEVELS).save(output / f'{key}.webp', 'WEBP', lossless=True, method=2)
            previews[key] = [key, img.width, img.height]
    return previews


def prepare_practice_previews(dist: Path, workers: int):
    data = dist / 'data'
    layout = json.loads((data / 'past-layout.json').read_text())
    documents = {f'{subject}-question-bank': json.loads((data / f'{subject}-question-bank.json').read_text())
                 for subject in ('physics', 'cs')}
    math = json.loads((data / 'past-bank.json').read_text())
    documents.update({'past-layout': layout, 'past-bank': math})
    batches = defaultdict(dict)
    references = defaultdict(list)

    def collect(crop, source=None):
        is_maths = source is not None
        source = crop.get('pdf') or source
        coords = crop.get('crop')
        if not source or not source.startswith('assets/') or not coords:
            return
        spec = crop['page'], coords, is_maths
        key = blake2s(json.dumps((source, spec if is_maths else spec[:2])).encode(), digest_size=10).hexdigest()
        batches[source][key] = spec
        references[key].append(crop)

    for subject in ('physics', 'cs'):
        for question in documents[f'{subject}-question-bank']['questions']:
            for name in ('pages', 'markSchemePages'):
                for crop in question.get(name, []):
                    collect(crop)
    sources = {paper['id']: paper['pdf'] for paper in math['papers']}
    for question in math['questions']:
        for crop in layout['questions'].get(question['id'], question['pages']):
            collect(crop, sources[question['paper']])
        for crop in question.get('markSchemePages', []):
            collect(crop)

    output = dist / 'assets/practice-previews'
    output.mkdir(parents=True, exist_ok=True)
    written = 0
    with ProcessPoolExecutor(max_workers=workers) as pool:
        for previews in pool.map(partial(render_paper, dist=dist, output=output), batches.items()):
            for key, preview in previews.items():
                for crop in references[key]:
                    crop['preview'] = preview
            written += len(previews)
    for filename, document in documents.items():
        (data / f'{filename}.json').write_text(json.dumps(document, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f'Prepared {written} question and answer previews from the original PDFs', flush=True)
