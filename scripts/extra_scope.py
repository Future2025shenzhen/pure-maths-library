"""Associate complete exam questions with the published textbook chapters."""

import json
from pathlib import Path
import re

from ial_scope import ial_scope

DATA = Path(__file__).resolve().parents[1] / 'dist/data'
TAXONOMY = json.loads((DATA / 'extra-topics.json').read_text())
PATTERNS = {
    key: [re.compile(pattern, re.I) for _, _, pattern in TAXONOMY[key] if pattern]
    for key in ('P4', 'S1', 'M1', 'biology', 'chemistry', 'economics', 'addmaths')
}
MATH = {'P4', 'S1', 'M1'}
PART = re.compile(r'(?m)^\s*\([a-l]\)\s*|(?m:^\s*\((?:i|ii|iii|iv|v|vi)\)\s*)')
OPTION = re.compile(r'(?m)^[ \t]*([A-D])(?:[ \t]{2,}|[ \t]*$)')
ANSWER_ROW = re.compile(r'(?m)^[ \t]*(\d{1,2})[ \t]*\n[ \t]*([A-D])[ \t]*\n[ \t]*1[ \t]*$')
MATH_REVIEW = {
    ('P4-2025-6-base', 4): [2, 6],
    ('P4-2024-6-base', 1): [6],
    ('P4-2021-1-base', 8): [7],
    ('addmaths-2025-6-12', 1): [3, 4],
    ('addmaths-2025-6-12', 12): [12, 15],
    ('addmaths-2019-6-12', 2): [2, 3],
    ('addmaths-2019-6-12', 10): [12],
}


def answer_key(document):
    return {int(number): letter for page in list(document)[1:]
            for number, letter in ANSWER_ROW.findall(page.get_text())}


def multiple_choice(text, answer=None):
    markers = list(OPTION.finditer(text))
    # Work backwards so diagram labels before the actual options cannot win.
    end = len(text)
    selections = {}
    for letter in 'DCBA':
        marker = next((item for item in reversed(markers) if item[1] == letter and item.end() <= end), None)
        if marker is None:
            return text, ''
        selections[letter] = text[marker.end():end]
        end = marker.start()
    return text[:end], selections.get(answer, '')
FILL = re.compile(r'[_·.…]{5,}|(?:DO NOT WRITE IN THIS AREA)|\[?Turn over\]?|\*\w{8,}\*', re.I)


def normalize(text):
    return re.sub(r'\s+', ' ', FILL.sub(' ', text)).replace('−', '-').strip()


def hits(key, text):
    return {index for index, pattern in enumerate(PATTERNS[key], 1) if pattern.search(text)}


def math_scope(key, setup, prompts):
    text = normalize(' '.join((setup, *prompts)))
    demand = normalize(' '.join(prompts)) if prompts else text
    chapters = hits(key, text)
    if key == 'P4':
        if 1 in chapters and not re.search(r'contradiction|irrational|\binteger solutions\b', text, re.I):
            chapters.discard(1)
        if 6 in chapters and re.search(r'differential equation', text, re.I) and not re.search(
            r'(?:differentiate|tangent to|normal to|stationary point|related rates?)', demand, re.I
        ):
            chapters.discard(5)
        if re.search(r'(?:area (?:of|bounded)|dy\s*/\s*dx\s*=.{0,45}solve)', demand, re.I):
            chapters.add(6)
    elif key == 'S1':
        if chapters & {6, 7}:
            if 7 in chapters and not re.search(r'discrete random variable', text, re.I):
                chapters.discard(6)
            if not re.search(r'independent|mutually exclusive|venn diagram|tree diagram|exactly \d+ of', demand, re.I):
                chapters.discard(4)
            if not re.search(r'histogram|box (?:plot|diagram)|estimate.{0,30}sample|linear interpolation|interquartile range|estimate.{0,25}median', demand, re.I):
                chapters.discard(2)
        if 5 in chapters and not re.search(
            r'mean|variance|standard deviation|quartile|median', demand, re.I
        ):
            chapters.discard(2)
    else:
        if not re.search(r'modelled|modelling assumption|mathematical model', demand, re.I):
            chapters.discard(1)
        if 8 in chapters:
            chapters.discard(7)  # equilibrium of a body is assessed in Moments
        if 6 in chapters and not re.search(
            r'distance|time taken|greatest height|speed.time graph|acceleration', demand, re.I
        ):
            chapters.discard(2)
            if not re.search(r'tension|\bforce\b', demand, re.I):
                chapters.discard(4)
        if 3 in chapters and not re.search(r'\bacceleration\b|force|pulley', text, re.I):
            chapters.discard(4)
    return sorted(chapters), bool(chapters)


def addmaths_scope(text, scheme, year):
    setup, *parts = PART.split(text)
    prompt = normalize(' '.join(parts)) or normalize(setup)
    combined = normalize(text)
    chapters = hits('addmaths', combined)
    answer_topics = hits('addmaths', normalize(scheme))
    # Do not assign a chapter merely because one possible marking method uses it.
    if not chapters:
        chapters = answer_topics
    if 12 in chapters and re.search(r'\b(?:ln|log|sin|cos|tan)\b|exponential', combined, re.I):
        chapters.add(14)
        if not re.search(r'second derivative|stationary point|normal to|tangent to|small increment|rate of change', prompt, re.I):
            chapters.discard(12)
    if 15 in chapters and not re.search(r'integrat|∫|area (?:of|bounded|enclosed)|\bdx\b', prompt, re.I) and 12 in chapters:
        chapters.discard(15)
    if 16 in chapters and not re.search(r'stationary point|tangent|normal|differentiate|integrat', prompt, re.I):
        chapters.difference_update((12, 15))
    if 8 in chapters:
        if not re.search(r'solve.{0,35}(?:sin|cos|tan)|trigonometr|identity', prompt, re.I):
            chapters.discard(9)
        if not re.search(r'equation of (?:the|a) circle|coordinates of the centre', combined, re.I):
            chapters.discard(7)
        if not re.search(r'integrat|∫|\bdx\b|area under (?:the|a) curve', combined, re.I):
            chapters.discard(15)
    if year >= 2025:
        chapters.discard(17)
    direct = hits('addmaths', prompt) & chapters
    return sorted(chapters), bool(chapters and (direct or chapters & answer_topics))


# Required textbook chapters, in question order. Keep variants independent.
RECENT_PURE = {
    'P1-2026-6-base': '19 5 6 12 234 145 7 89 46 234',
    'P1-2026-6-A': '19 1 6 12 458 7 58 134 46 23',
    'P1-2026-1-base': '89 23 35 56 67 45 8 58 46',
    'P1-2026-1-A': '3 1 58 5 3458 67 18 23 6 48',
    'P1-2025-10-base': '58 19 6 12 34 45 7 58 46 458',
    'P1-2025-10-A': '46 38 12 5 9 2 67 45 58 4',
    'P2-2026-6-base': '1 6 5 1 8 3 4 28 27',
    'P2-2026-6-A': '1 8 5 7 8 3 2 4 6 1',
    'P2-2026-1-base': '4 8 1 8 2 7 3 6 5 78',
    'P2-2026-1-A': '5 5 8 1 8 2 27 56 3 4',
    'P2-2025-10-base': '5 4 38 1 6 2 78 5 3',
    'P2-2025-10-A': '5 4 8 1 3 2 6 8 57 27',
    'P3-2026-6-base': '68 25 6 37 5 6 56 34 267',
    'P3-2026-6-A': '2 568 6 5 2 34 367 56 36 34',
    'P3-2026-1-base': '38 56 7 5 25 34 2 56 234 5',
    'P3-2026-1-A': '6 2 37 36 34 26 23 2 38',
    'P3-2025-10-base': '25 28 56 34 6 567 26 2 34',
    'P3-2025-10-A': '57 368 6 356 34 28 25 34',
}

# Decimal section IDs, indexed by paper and question number.
SCHOOL_SECTIONS = {
    'cs-2025-10-11': '1.1 3.1,1.2 1.3 2.1 2.3 3.4,1.1 2.2 3.2 3.3 5.3,4.2 5.3,3.4 6.2 6.3,3.1 3.3 4.1,2.1 3.2'.split(','),
    'cs-2025-10-12': '1.1 3.2,1.1,4.2,3.1,3.1 4.1,4.1 5.1 5.3,2.1 2.2 3.1 3.3 6.2 6.3'.split(','),
    'cs-2025-10-13': '1.1 3.1 3.2 6.1,3.1 3.3,2.1,5.3,1.2 1.3,4.2 6.3'.split(','),
    'cs-2025-10-21': '9.1 9.2,7.4,8.1,7.2 10.1 10.2,7.1,7.2 7.3 7.4 8.1,7.2 8.1,9.1 9.2,7.2 8.1,7.2 8.1,7.2 7.3 8.1 8.2'.split(','),
    'cs-2025-10-22': '8.1,7.2 7.4 8.1 8.2,7.4 8.1,7.2 7.3 8.1,7.2 7.4 8.1 8.2,10.1 10.2,9.1 9.2,7.2 8.1 8.2'.split(','),
    'cs-2025-10-23': '8.1,7.2 8.1,8.1,7.2 10.1 10.2,7.2 7.4 8.1,7.2 8.2,7.2 7.3 7.4 8.1 8.2,9.1 9.2,7.2 8.1,7.2 7.3 8.1 8.2'.split(','),
    'cs-2025-3-12': '1.1,1.2 1.3 2.1,3.1 3.3,3.1 3.2 6.1,3.4 5.1,6.3,4.2'.split(','),
    'cs-2025-3-22': '7.2 8.1 8.2,7.2 8.1 8.3,7.1 7.2,7.2 7.3 8.1,7.4 8.1,7.2 7.4 8.1 8.2,7.2 7.4 8.1,9.1 9.2,10.1 10.2,7.2 7.3 8.1 8.2'.split(','),
    'cs-2025-6-11': '1.3 2.1,1.1,1.2,2.1 2.2,3.1,1.1 1.3 2.3,3.3,4.1 6.2,4.1 5.2 5.3'.split(','),
    'cs-2025-6-12': '1.1 3.3,1.2 1.3 3.2,2.1 2.2 3.2 4.1 4.2,3.1 3.3,5.1 6.2 6.3'.split(','),
    'cs-2025-6-13': '1.1 1.2 4.1,3.3,1.1 3.1 3.4,4.1,5.1 5.3,2.1 3.2 6.1 6.3,2.2'.split(','),
    'cs-2025-6-21': '7.4,7.3 8.1,7.2 8.1 8.2,7.2 8.1,7.2 8.1,7.2 7.4 8.1,10.1 10.2,9.1 9.2,7.2 8.1,7.2 7.4,7.2 8.1 8.2'.split(','),
    'cs-2025-6-22': '7.1,7.1 8.1,7.3 7.4 8.1,7.2 7.3 8.1 8.2,7.2 7.4 8.1 8.2,7.2 7.4 8.1,7.2 8.1,8.1 10.1 10.2,9.1 9.2,7.2 7.3 8.1'.split(','),
    'cs-2025-6-23': '7.2 8.1,8.1,7.2 7.4 8.1 8.2,7.2 7.3 7.4 8.1,9.1 9.2,7.2 7.4 8.1 8.2,10.1 10.2,7.2 7.3 8.1 8.2'.split(','),
    'cs-2026-3-12': '1.2 1.3,3.4 5.1,3.1 3.2 6.1 6.2,2.1,3.3,1.1,2.1 2.2 3.2,4.1,2.2 4.2'.split(','),
    'cs-2026-3-22': '7.3 7.4 8.1,7.2 7.3 8.1 8.2,7.1,8.1,7.2 7.4 8.1 8.2,7.2 7.4 8.1,10.1 10.2,9.1 9.2,7.2 7.3 8.1 8.2'.split(','),
    'cs-2026-6-11': '1.1 1.3,3.1 3.2 3.3,1.1,2.1 3.1 4.1,4.2,2.3 3.4 5.1,3.2 6.1 6.2 6.3,1.2 1.3'.split(','),
    'cs-2026-6-12': '1.1 3.2,3.1 3.3,1.1 1.3 2.1 3.4,2.2 2.3 3.2,5.3,1.2 3.3 6.3,3.4 4.2'.split(','),
    'cs-2026-6-13': '1.2 1.3 3.3,2.1 2.2 2.3,3.2 3.3,1.1 3.1 3.3,4.2 5.1,6.3,2.3 5.3,1.1 3.1 3.2'.split(','),
    'cs-2026-6-21': '7.3 8.1,8.1,8.1,7.2 8.1 8.2,7.2 7.3 8.1,8.1,7.2 7.4 8.1 8.2,10.1 10.2,9.1 9.2,7.2 7.3,7.2 8.1,7.2 7.3 8.1 8.2'.split(','),
    'cs-2026-6-22': '7.2 8.1,8.1,7.2 7.3 8.1 8.2,7.1,7.2 7.4 8.1 8.2,7.2 7.4 8.1,7.2 8.1,10.1 10.2,9.1 9.2,7.2 8.1 8.2'.split(','),
    'cs-2026-6-23': '7.2 8.1,8.1,7.2 7.3 7.4 8.1 8.2,7.2 7.3 7.4 8.1 8.2,7.2 7.4,7.2 8.1,10.1 10.2,9.1 9.2,8.1,7.2 8.1 8.2'.split(','),
    'physics-2025-10-21': '1.1,1.2,1.3,1.4,1.5,1.5,1.6,1.7,1.8,2.1,2.1,2.2,2.2,2.3,2.3,2.3,3.2,3.1,3.2,3.2,3.2,3.3,3.4,4.1,4.2,4.2,4.2,4.3,4.3,4.5,4.5,4.5,5.1,5.2,5.2,5.2,5.2,6.1,6.1,6.2'.split(','),
    'physics-2025-10-22': '1.1,1.2,1.3,1.4,1.5,1.6,1.7,1.7,1.8,2.1,2.2,2.1,2.2,2.2,2.3,2.3,3.1,3.1,3.2,3.2,3.3,3.4,3.4,4.1,4.3,4.2,4.3,4.4,4.4,4.5,4.5,4.5,4.5,5.1,5.2,5.2,5.2,6.1,6.2,6.2'.split(','),
    'physics-2025-10-23': '1.1,1.2,1.2,1.3,1.4,1.5,1.5,1.6,1.7,1.7,2.1,2.1,2.2,2.2,2.3,2.3,2.3,3.1,3.2,3.2,3.2,3.3,3.4,4.5,4.2,4.2,4.2,4.3,4.3,4.3,4.3,4.5,5.2,5.2,5.2,5.2,5.2,6.1,6.1,6.2'.split(','),
    'physics-2025-10-41': '1.2 1.7,1.3 6.1,1.7,2.2,3.4,3.2,1.7 4.2 4.3,4.5,5.1,6.1 6.2'.split(','),
    'physics-2025-10-42': '1.1 1.2 1.6,1.2 1.5,1.7,2.1,2.2,3.1,4.2 4.3,4.1 4.5,5.2,6.1 6.2'.split(','),
    'physics-2025-10-43': '1.2 1.7,1.6,1.7,1.4 1.8,3.1 3.3,4.2 4.3,4.5,5.1,6.2,6.1'.split(','),
    'physics-2025-10-61': '1.1 1.5,4.2 4.3,3.2,2.2'.split(','),
    'physics-2025-10-62': '1.1 3.2,4.2 4.3,2.2 2.3,1.2 1.5'.split(','),
    'physics-2025-10-63': '1.1,4.2 4.3,3.2,2.2'.split(','),
    'physics-2025-3-22': '1.5,1.2,1.2,1.2,1.5,1.7,1.8,1.6,1.7,1.7,1.7,1.7,2.1,2.2,2.3,2.1,2.2,2.3,3.1,3.4,3.2,3.2,3.2,4.2,4.2,4.3,4.2,4.3,4.3,4.5,4.5,4.5,4.5,5.2,5.2,5.2,5.2,5.1,6.1,6.2'.split(','),
    'physics-2025-3-42': '1.1 1.5,1.5 1.6,1.7 4.2 4.4,1.2,4.3,3.2,3.1 3.2,4.1,5.2,6.1'.split(','),
    'physics-2025-3-62': '1.1 1.5,2.2 2.3,3.2,4.2 4.3'.split(','),
    'physics-2025-6-21': '1.2,1.5,1.4,1.4,1.5,1.5,1.6,1.6,1.8,2.1,2.1,2.2,2.2,2.1,2.3,2.3,3.1,3.2,3.2,3.2,3.2,3.3,3.4,4.1,4.2,4.2,4.3,4.3,4.5,4.5,4.5,4.5,5.1,5.1,5.2,5.2,5.2,6.1,6.2,6.2'.split(','),
    'physics-2025-6-22': '1.1,1.2,1.2,1.3,1.4,1.5,1.6,1.7,1.7,2.1,2.1,2.1,2.1,2.2,2.3,2.3,3.1,3.1,3.1,3.2,3.2,3.2,3.3,3.4,3.4,4.2,4.2,4.2,4.3,4.3,4.3,4.5,4.5,5.1,5.2,5.2,5.2,6.1,6.2,6.2'.split(','),
    'physics-2025-6-23': '1.1,1.2,1.2,1.3,1.4,1.5,1.5,1.6,1.7,2.1,2.1,2.1,2.2,2.2,2.3,2.3,3.1,3.2,3.2,3.2,3.3,3.4,3.1,4.1,4.2,4.3,4.2,4.3,4.4,4.5,4.5,4.5,5.2,5.1,5.2,5.2,5.2,6.1,6.2,6.1'.split(','),
    'physics-2025-6-41': '1.1 1.2,1.5,1.7,2.3 4.4,3.2,4.1,4.2 4.3,4.5,5.2,1.3 6.1'.split(','),
    'physics-2025-6-42': '1.2,1.5,1.6,2.2 2.3,3.4,3.2,4.2,4.5,5.2,1.3 6.1'.split(','),
    'physics-2025-6-43': '1.2,1.6,1.5 1.7,2.2,3.2,3.1 3.4,4.2 4.3,1.7 4.2,4.5,6.2,5.2'.split(','),
    'physics-2025-6-61': '1.4,2.2 2.3,3.2,4.2'.split(','),
    'physics-2025-6-62': '1.1,4.3,3.2,1.1'.split(','),
    'physics-2025-6-63': '1.1 1.5,2.2 2.3,4.2 4.3,3.2'.split(','),
    'physics-2026-3-22': '1.4,1.3,1.2,1.2,1.5,1.5,1.6,1.7,1.8,2.1,2.1,2.2,2.2,2.2,2.3,2.3,3.1,3.2,3.2,3.2,3.2,3.3,3.4,3.4,4.1,4.2,4.2,4.3,4.3,4.5,4.5,4.5,4.5,5.1,5.1,5.2,5.2,5.1,6.1,6.2'.split(','),
    'physics-2026-3-42': '1.2,1.4,1.8,1.7 2.2 2.3,2.1,3.2,4.2 4.3,4.2 4.5,5.2,6.2,6.1'.split(','),
    'physics-2026-3-62': '1.1 1.4,1.1 1.5,4.3,2.2 2.3'.split(','),
    'physics-2026-6-21': '1.1,1.7,1.2,1.3,1.5,1.5,1.6,1.7,1.8,2.1,2.1,2.1,2.2,2.3,2.3,2.3,3.1,3.4,3.2,3.2,3.3,3.2,3.4,3.4,4.1,4.5,4.2,4.3,4.3,4.3,4.3,4.5,4.5,4.5,5.1,5.2,5.2,5.2,6.1,6.2'.split(','),
    'physics-2026-6-22': '1.4,1.2,1.3,1.5,1.5,1.5,1.7,1.7,1.8,2.2,2.1,2.1,2.2,2.2,2.2,2.3,3.1,3.2,3.2,3.2,3.2,3.3,3.4,3.4,4.1,4.1,4.2,4.2,4.3,4.4,4.5,4.5,4.5,5.1,5.2,5.2,5.2,5.2,6.1,6.2'.split(','),
    'physics-2026-6-23': '1.1,1.2,1.3,1.5,1.5,1.6,1.7,1.7,1.8,2.1,2.1,2.1,2.2,2.3,2.3,2.3,3.1,3.4,3.2,3.2,3.2,3.3,3.3,3.4,4.1,4.2,4.2,4.3,4.3,4.4,4.5,4.5,4.5,5.1,5.2,5.2,5.2,5.2,6.1,6.2'.split(','),
    'physics-2026-6-41': '1.2 1.7,1.1 1.4,3.1,4.1,2.1,2.3,1.7 4.3,4.2 4.4,3.2 3.3,1.7 5.1'.split(','),
    'physics-2026-6-42': '1.1 1.2,1.5 6.1,1.7 2.2,1.6,2.2 2.3,3.2,3.4 4.5,4.2 4.3,5.2,5.1,6.1 6.2'.split(','),
    'physics-2026-6-43': '1.2,1.8,2.1,2.2,3.1,3.2,4.3,4.2 4.5,4.5,5.1 5.2,6.2'.split(','),
    'physics-2026-6-61': '1.1 1.5,4.2 4.3,3.2,2.2'.split(','),
    'physics-2026-6-62': '1.1 1.4,2.2 2.3,4.2 4.3,1.1'.split(','),
    'physics-2026-6-63': '1.1 1.4,1.1 1.5,4.3,2.2'.split(','),
}

def question_scope(key, text, *, number, year, mcq=False, answer=None, paper=None, scheme_text='', component=None):
    """Return detected chapter IDs and whether all identifiable prompts have evidence."""
    if paper in RECENT_PURE:
        return list(map(int, RECENT_PURE[paper].split()[number-1])), True
    if paper in SCHOOL_SECTIONS:
        return SCHOOL_SECTIONS[paper][number-1].split(), True
    if (paper, number) in MATH_REVIEW:
        return MATH_REVIEW[paper, number], True
    if key in ('cambridge-maths', 'edexcel-further'):
        return ial_scope(key, text, scheme_text, component, year)
    if key == 'addmaths':
        return addmaths_scope(text, scheme_text, year)
    if key == 'esl':
        if number == 4 and year < 2024 and re.search(r'write\s+(?:a|your)\s+summary', text, re.I):
            return [7], True
        return [number], True
    if mcq:
        stem, correct_option = multiple_choice(text, answer)
        primary = hits(key, normalize(stem))
        if not primary and correct_option:
            primary = hits(key, normalize(correct_option))
        if stem == text:
            return sorted(primary), False
        return sorted(primary), len(primary) == 1

    text = re.sub(r'^\s*(?:blank\s*)?\d{1,2}\.\s*', '', text, count=1, flags=re.I)
    setup, *parts = PART.split(text)
    prompts = [part for part in parts if re.search(r'[A-Za-z]{3}', normalize(part))]
    if key in MATH:
        return math_scope(key, setup, prompts)
    if not prompts:
        chapters = hits(key, normalize(text))
        return sorted(chapters), len(chapters) == 1

    found = [hits(key, normalize(prompt)) for prompt in prompts]
    chapters = set().union(*found)
    # A topic can appear only in the context. Use the context as a fallback
    # when no prompt can be classified, never to fill a missing requirement.
    if not chapters:
        chapters.update(hits(key, normalize(setup)))
    return sorted(chapters), all(found)


def migrate_physics(dist):
    """Flag Physics questions whose source text does not support the indexed scope."""
    path = dist / 'data/physics-question-bank.json'
    bank = json.loads(path.read_text())
    specific = {
        '1.1': r'measurement technique|measuring cylinder|micrometer|vernier|stopwatch|scalar quantity|vector quantity',
        '1.2': r'\bacceleration\b|velocity.time|distance.time|speed.time|free fall|(?:calculate|what is|find) (?:the )?(?:average )?(?:speed|velocity)',
        '1.3': r'gravitational field strength|difference between mass and weight|weight.{0,30}\bnewtons?\b',
        '1.4': r'\bdensity\b|mass per unit volume',
        '1.5': r'resultant force|hooke|spring constant|turning effect|centripetal|friction|moment of (?:a|the) force',
        '1.6': r'\bmomentum\b|\bimpulse\b',
        '1.7': r'work done|\befficiency\b|kinetic energy|potential energy|energy resource|power output',
        '1.8': r'\bpressure\b|manometer|barometer|hydraulic',
        '2.1': r'brownian|kinetic particle|absolute zero|gas pressure',
        '2.2': r'specific heat|heat capacity|latent heat|thermal expansion|boiling point|\bevaporation\b',
        '2.3': r'\bconduction\b|\bconvection\b|infrared radiation|thermal insulation',
        '3.1': r'wavefront|ripple tank|\bdiffraction\b|transverse wave|longitudinal wave|wave equation',
        '3.2': r'\brefraction\b|refractive index|focal length|critical angle|\blens\b|total internal reflection',
        '3.3': r'electromagnetic spectrum|radio waves|infrared radiation|ultraviolet|microwaves',
        '3.4': r'\bsound waves?\b|\bultrasound\b|\becho\b|\bloudness\b',
        '4.1': r'\bmagnetis|magnetic field lines|permanent magnet|magnetic poles',
        '4.2': r'electric charge|\bcurrent\b.{0,20}\bcharge\b|electromotive force|\bresistivity\b|\bcoulombs?\b|(?:calculate|what is|find) (?:the )?(?:current|voltage|resistance|potential difference)',
        '4.3': r'\bcircuit\b|potential divider|\bthermistor\b|parallel resistors|light.dependent resistor',
        '4.4': r'\bfuse\b|circuit breaker|earth wire|live wire|neutral wire',
        '4.5': r'electromagnetic induction|\btransformer\b|motor effect|slip rings|split.ring|alternating current generator',
        '5.1': r'alpha.particle scattering|\bnucleon\b|atomic number|nuclear model|nuclear fission|nuclear fusion',
        '5.2': r'\bradioactiv|\bhalf.life\b|background radiation|count rate|ionising radiation|nuclear decay',
        '6.1': r'solar system|\bplanets?\b|\bmoon\b|\bcomets?\b',
        '6.2': r'\bredshift\b|\bgalax|big bang|cosmic microwave|light.year|\bsupernova\b',
    }
    patterns = {key: re.compile(pattern, re.I) for key, pattern in specific.items()}
    for question in bank['questions']:
        search = question.get('searchText', '')
        if question['paperType'] in (1, 2):
            # Remove cover directions if the crop text began on the cover.
            candidates = re.split(rf'(?m)^\s*{question["number"]}(?:[.)]?[ \t]+|[.)]?\n)', search, maxsplit=1)
            search = candidates[-1]
            search, _ = multiple_choice(search)
        setup, *parts = PART.split(search)
        units = [normalize(part) for part in parts if re.search(r'[A-Za-z]{3}', normalize(part))]
        units = units or [normalize(setup)]
        matches = [{key for key, pattern in patterns.items() if pattern.search(unit)} for unit in units]
        evidence = set().union(*matches)
        if question['year'] < 2023:
            evidence.difference_update(('6.1', '6.2'))
        question['scopeComplete'] = bool(evidence) and all(len(part) == 1 for part in matches)
        question['requiredSections'] = sorted(evidence, key=lambda value: tuple(map(int, value.split('.'))))
    path.write_text(json.dumps(bank, ensure_ascii=False, separators=(',', ':')) + '\n')
