"""Check what Nu says about the articles and theses, and build its word index.

    python website/scripts/check-nu-papers.py            check only
    python website/scripts/check-nu-papers.py --index    also write nu-papers-index.json

The check reads the PDF files with pdftotext (it comes with Git for Windows). For each text in
nu-papers.json it looks for every number on the pages that the text names as its source.
It finds wrong numbers and wrong pages. It cannot judge whether a sentence is a fair summary:
a person has to read that.

The index lists on which pages a word appears, so Nu can answer "where does he mention
lithography?". It holds words and page numbers, not the text.
"""
import json
import re
import subprocess
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = json.loads((ROOT / 'nu-papers.json').read_text(encoding='utf-8'))
WORKS = DATA['works']
# Pages with contents, lists or references: a word there says nothing about the work itself.
SKIP = {'phd-2026': [*range(4, 19), *range(116, 140)], 'msc-2021': [*range(4, 7), *range(8, 19), *range(76, 80)],
        'ome-2026': [14, 15], 'oe-2025': [14], 'eti-2026': [9, 10], 'ol-2024': []}
COMMON = set('the and for with that this from are was were which can has have had not but its their these those been also than into over such each more most other using used use may our one two three both between where when while then thus however therefore only they them there here will would could should about after before because through under above below very same see fig figs figure table chapter section et al via per'.split())


def plain(text):
    text = unicodedata.normalize('NFKD', text)
    return ''.join(c for c in text if not unicodedata.combining(c)).replace('\u2212', '-').replace('\u00ad', '')


def pages_of(work):
    result = subprocess.run(['pdftotext', '-enc', 'UTF-8', str(ROOT / WORKS[work]['file']), '-'], capture_output=True, check=True)
    pages = plain(result.stdout.decode('utf-8', errors='replace')).split('\f')[:-1]
    assert len(pages) == WORKS[work]['pages'], f'{work}: {len(pages)} pages in the PDF'
    return pages


def numbers(text):
    """Numbers in a text, without the ones inside chemical formulas (TiO2) and powers (10^-9)."""
    text = re.sub(r'[⁰¹²³⁴-⁹⁻]+|[₀-₉]+', '', text)
    return re.findall(r'(?<![A-Za-z\d.])\d+(?:\.\d+)?(?![\d])', text)


def main():
    text = {work: pages_of(work) for work in WORKS}
    problems, checked, ids = [], 0, {n['id'] for n in DATA['notes']}

    def check(name, say, sources, own=()):
        nonlocal checked
        found = []
        for work, page in sources:
            if not 1 <= page <= WORKS[work]['pages']:
                problems.append(f'{name}: page {page} of {work} does not exist')
                return
            found.append(text[work][page - 1])
        there = ' '.join(found)
        for item in own:      # numbers written in another way than in the PDF, checked by a person
            say = say.replace(item, ' ')
        for number in numbers(say):
            checked += 1
            if not re.search(rf'(?<![\d.]){re.escape(number)}(?!\d|\.\d)', there):
                problems.append(f'{name}: {number} is not on {sources}')

    for work, entry in WORKS.items():
        for part in ('simple', 'what', 'why', 'how', 'result', 'limits', 'next', 'who'):
            sources = [s if len(s) == 2 else [work, s[0]] for s in entry[part]['from']]
            check(f'{work}/{part}', entry[part]['say'], sources)
        assert entry['doi'] in (ROOT / 'research.html').read_text(encoding='utf-8'), f'{work}: DOI is not on the Research page'
    for note in DATA['notes']:
        check(note['id'], note['say'], note['from'], note.get('own', ()))
        if 'more' in note:
            check(note['id'] + '/more', note['more'], note.get('moreFrom', note['from']))
        problems.extend(f'{note["id"]}: there is no note {n}' for n in note.get('next', []) if n not in ids)
        for key in ('must', 'hint'):
            re.compile(note[key])
    if len(ids) != len(DATA['notes']):
        problems.append('two notes have the same id')

    if '--index' in sys.argv:
        order, words = list(WORKS), {}
        for k, work in enumerate(order):
            for number, page in enumerate(text[work], 1):
                if number in SKIP[work]:
                    continue
                joined = re.sub(r'-\s*\n\s*', '', page.lower())
                for word in set(re.findall(r'[a-z][a-z0-9]{2,}', joined)) - COMMON:
                    words.setdefault(word, {}).setdefault(k, []).append(number)
        # A letter group that appears once is mostly a broken formula or a name in a list.
        kept = {w: p for w, p in sorted(words.items()) if len(w) <= 24 and (len(w) > 4 or sum(map(len, p.values())) > 1)}
        index = {'works': order, 'words': {w: ';'.join(f'{k}:{",".join(map(str, n))}' for k, n in p.items()) for w, p in kept.items()}}
        (ROOT / 'nu-papers-index.json').write_text(json.dumps(index, separators=(',', ':')), encoding='utf-8', newline='\n')

    print(json.dumps({'status': 'failed' if problems else 'passed', 'notes': len(ids), 'works': len(WORKS), 'numbers_checked': checked, 'problems': problems}, indent=1, ensure_ascii=False))
    sys.exit(bool(problems))


if __name__ == '__main__':
    main()
