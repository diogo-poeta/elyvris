from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit, unquote
import json
root=Path(__file__).resolve().parent.parent
class Page(HTMLParser):
    def __init__(self,p):
        super().__init__(); self.path=p; self.ids=set(); self.links=[]; self.headings=0
        self.feed(p.read_text(encoding='utf-8'))
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if 'id' in a:
            assert a['id'] not in self.ids, f'Duplicate id {a["id"]} in {self.path.name}'
            self.ids.add(a['id'])
        if tag=='h1':self.headings+=1
        for attr in ['href','src']:
            if attr in a:self.links.append(a[attr])
pages={p.name:Page(p) for p in root.glob('*.html')}
SCRIPT_HEADINGS={'play.html'}
checked=0
for page in pages.values():
    expected=0 if page.path.name in SCRIPT_HEADINGS else 1
    assert page.headings==expected, f'{page.path.name}: expected {expected} primary heading(s), found {page.headings}'
    for href in page.links:
        u=urlsplit(href)
        if u.scheme or u.netloc or href.startswith('data:'):continue
        target=(page.path.parent/unquote(u.path)).resolve() if u.path else page.path.resolve()
        assert target.exists(), f'{page.path.name}: missing {href}'
        # A coating design or an Atlas sphere travels in the link (#d=...), not as an anchor.
        if u.fragment and target.suffix=='.html' and not (target.name in {'coating.html','coating-report.html','atlas.html'} and u.fragment.startswith('d=')):
            assert unquote(u.fragment) in pages[target.name].ids, f'{page.path.name}: missing anchor {href}'
        checked+=1
# One cache key per file: a worker or page that fetches an older ?v= can keep stale data.
import re
keys={}
for f in [*root.glob('*.html'),*root.glob('*.js')]:
    for m in re.finditer(r"([\w./-]+\.(?:js|css|json|svg|png|webp|wasm))\?v=([\w.-]+)",f.read_text(encoding='utf-8')):
        keys.setdefault(m.group(1).split('/')[-1],{}).setdefault(m.group(2),[]).append(f.name)
for name,v in keys.items():
    assert len(v)==1, f'{name} is loaded with different cache keys: {v}'
home=(root/'index.html').read_text(encoding='utf-8')
research=(root/'research.html').read_text(encoding='utf-8')
assert 'lab.html' not in home, 'The legacy calculator must not return to the homepage'
assert all(x in research for x in ['research-reader.js','10.5281/zenodo.6346240','OL.536925','OME.611814','OE.564577','eti.2026.104895','unibi/3020621']), 'List the MSc thesis, all four articles and the PhD thesis'
assert research.count('class="paper"')==6, 'Six papers to read in the page'
assert research.count('Optica Publishing Group')==3 and 'CC BY-NC-ND' in research and 'CC BY 4.0' in research, 'Keep the copyright notices required to post the PDFs'
assert not (root/'cv.html').exists() and 'cv.html' not in home, 'The CV page stays removed'
assert (root/'publications.bib').read_text(encoding='utf-8').count('@article{')==4
# Accounts (docs/ACCOUNTS-DESIGN.md): strict policies, the header link, the privacy page.
def csp(name):
    m=re.search(r'http-equiv="Content-Security-Policy" content="([^"]+)"',(root/name).read_text(encoding='utf-8'))
    assert m, f'{name}: no Content-Security-Policy'
    return {d.split()[0]:d.split()[1:] for d in (x.strip() for x in m.group(1).split(';')) if d}
cfg=re.search(r"const PROJECT = \{ url: '([^']*)'",(root/'account-config.js').read_text(encoding='utf-8')).group(1)
for name in pages:
    pol=csp(name)
    assert "'unsafe-inline'" not in pol.get('script-src',[]) and "'unsafe-eval'" not in pol.get('script-src',[]), f'{name}: scripts must stay strict'
    html=(root/name).read_text(encoding='utf-8')
    if 'account-client.js' in html:
        assert 'http://127.0.0.1:8775' in pol['connect-src'], f'{name}: connect-src lacks the local accounts mock'
        if cfg: assert cfg in pol['connect-src'], f'{name}: connect-src lacks the accounts project {cfg}'
    if 'class="top' in html and name not in ('play.html','account.html','privacy.html'):
        assert 'account-menu.js' in html and 'account-config.js' in html, f'{name}: the header needs the account menu'
acc=csp('account.html')
assert acc['script-src']==["'self'",'https://challenges.cloudflare.com'] and acc['frame-src']==['https://challenges.cloudflare.com'], 'account.html: only the site and Turnstile may run scripts'
assert acc['form-action']==["'none'"] and acc['base-uri']==["'none'"] and acc['object-src']==["'none'"], 'account.html: form-action, base-uri and object-src none'
acct=(root/'account.html').read_text(encoding='utf-8')
assert '<meta name="referrer" content="strict-origin">' in acct, 'account.html: the sign-in code must not leak in a Referer'
assert 'privacy.html' in acct and (root/'privacy.html').exists(), 'link the privacy notice'
for name in pages:
    if name!='account.html': assert 'challenges.cloudflare.com' not in (root/name).read_text(encoding='utf-8'), f'{name}: Turnstile only on the account page'
readme=(root.parent/'README.md').read_text(encoding='utf-8')
assert "It runs in the browser; nothing is uploaded." not in readme, 'README: say that saving to an account is the exception'
print(json.dumps({'status':'passed','pages':list(pages),'local_links_checked':checked,'research':'retained','publication_exports':4}))
