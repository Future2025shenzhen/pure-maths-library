"""Chapter evidence for Cambridge 9709 and Pearson Edexcel IAL Further Mathematics."""
import json
from pathlib import Path
import re

data = json.loads((Path(__file__).resolve().parents[1] / 'dist/data/ial-topics.json').read_text())
RULES = {
    key: [(chapter, group, re.compile(pattern, re.I))
          for chapter, (group, pattern) in zip(data.get('chapterIds', {}).get(key, range(1, len(rules) + 1)), rules, strict=True)]
    for key, rules in data['rules'].items()
}
PART = re.compile(r'^\s*(?:\([a-l]\)|\((?:ii|iii|iv|v|vi)\))', re.M)
DEPENDENT = re.compile(r'\bhence\b|\busing your\b|\bpart\s*\([a-z]\)|\bprevious answer\b', re.I)


def cambridge_component(component, year):
    number = component[0]
    if year == 2019:
        return {'5': '5旧', '6': '5', '7': '6'}.get(number, number)
    return number


def ial_scope(key, text, scheme, component, year):
    group = cambridge_component(component, year) if key == 'cambridge-maths' else component.rstrip('AR')
    rules = [(i, p) for i, g, p in RULES[key]
             if group in g.split(',')]

    def evidence(value):
        clean = re.sub(r'\s+', ' ', value)
        found = {i for i, pattern in rules if pattern.search(clean)}
        # An equation explicitly tested as a differential equation belongs
        # to that heading unless another independent part asks for calculus.
        if key == 'cambridge-maths' and 14 in found and re.search(r'differential equation', clean, re.I):
            found.difference_update((7, 8))
        return found

    setup, *parts = PART.split(text)
    prompts = [part for part in parts if re.search(r'[a-z]{3}', part, re.I)]
    primary = evidence(text)
    corroboration = evidence(scheme)
    if not primary:
        return sorted(corroboration), False
    # A single unambiguous subject signal may index a one-part question.
    # With subparts, only direct evidence or an explicit dependency is sufficient.
    if prompts:
        complete = all(evidence(part) or DEPENDENT.search(part) for part in prompts)
    else:
        complete = len(primary) == 1 and bool(primary & corroboration)
    return sorted(primary), complete
