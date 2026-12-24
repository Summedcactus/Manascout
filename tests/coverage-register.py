"""Index published route, control and module sources. Join evidence by family in docs/functional-coverage-2026.md."""
import csv
from html.parser import HTMLParser
from pathlib import Path
import re
import subprocess
import sys

out = Path(sys.argv[1])
out.mkdir(parents=True,exist_ok=True)
modules = sorted(Path('assets/js').glob('*.js'))
pages = [Path(f) for f in subprocess.check_output(['git','ls-files','*.html'], text=True).splitlines()]
tests = [(f.name,f.read_text()) for f in sorted(Path('tests').glob('*')) if f.suffix in ['.cjs','.py']]

def family(source):
    stem = str(source).split('/')[-1].split('.')[0] if str(source).endswith('.js') else str(source)
    if stem.startswith('deck'): return 'Studio'
    if stem.startswith('printing-identifier'): return 'Identifier'
    if stem.startswith('foil'): return 'Laboratory'
    if stem.startswith(('card/', 'original-mtg','guide-catalogue','card-page')): return 'Guides'
    if stem in ('app','index.html','search-intent','scryfall-client','url-state'): return 'Explorer'
    if stem=='printing-presentation': return 'Presentation'
    if stem=='comparisons': return 'Compare'
    if stem in ('scoutboard','collector-evidence','retailers'):return 'Discovery'
    if stem.endswith('.html'):return 'Information'
    return 'Consent'

def compact(s):
    return ' '.join(s.split())[:210]

class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.stack=[]
        self.controls=[]
        self.scripts=[]
        self.title=''
        self.noindex=False

    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag=='script' and a.get('src'):
            self.scripts.append(a['src'].split('?')[0])
        if tag=='meta' and a.get('name')=='robots' and 'noindex' in a.get('content',''):
            self.noindex=True
        if tag not in ('form','a','button','select','textarea','summary','input','area','option','title') and not a.get('role') in ('tab','switch','button','link','radio','checkbox','slider'): return
        row=[tag,a,self.getpos()[0],[]]
        if tag!='title':self.controls.append(row)
        if tag not in ['input','area']:self.stack.append(row)

    def handle_data(self,text):
        if self.stack:self.stack[-1][-1].append(text)

    def handle_endtag(self,tag):
        if self.stack and self.stack[-1][0]==tag:
            row=self.stack.pop()
            if tag=='title':self.title=compact(' '.join(row[-1]))

def write(name,rows):
    with (out/(name+'.csv')).open('w',newline='',encoding='utf-8-sig') as file:
        csv.writer(file).writerows(rows)
    print(name,len(rows)-1)

def safe(s):
    return "'"+s if isinstance(s,str) and s.startswith(('=','+','-','@')) else s

routes=[['source','route','title','family','noindex in source','controls incl options','direct scripts','verification']]
controls=[['family','source','line','kind','element','ID or name','label or action','value or destination','state','verification']]
engines=[['family','source','direct page count','required modules and globals','integration hosts in code','test file references','verification']]
usage={m.name:[] for m in modules}
for page in pages:
    doc=Page()
    doc.feed(page.read_text())
    key=family(page)
    path='/'+str(page).removesuffix('index.html')
    evidence='Structural validation. See '+key+' in register for scoped desktop and mobile checks.'
    routes.append([page,path,doc.title,key,doc.noindex,len(doc.controls),' '.join(doc.scripts),evidence])
    for script in doc.scripts:
        if Path(script).name in usage:usage[Path(script).name].append(path)
    for tag,a,line,body in doc.controls:
        label=a.get('aria-label') or a.get('title') or compact(' '.join(body)) or a.get('placeholder') or a.get('name') or a.get('id')
        controls.append([key,page,line,'HTML',tag,a.get('id',a.get('name','')),safe(label),safe(a.get('href',a.get('value',a.get('action','')))),','.join(k for k in ['hidden','disabled','required','checked','selected'] if k in a),'Unverified individually. See family journey evidence.'])
for module in modules:
    src=module.read_text()
    key=family(module)
    glob=set(re.findall(r'(?:root|window|globalThis)\.(ManaScout\w+)',src))
    deps=glob | set(re.findall(r'require\(["\']([^"\']+)["\']',src))
    hosts=set(re.findall(r'https://([\w.-]+)',src))
    direct=[name for name,t in tests if module.name in t or any(g in t for g in glob)]
    engines.append([key,module,len(usage[module.name]),' '.join(sorted(deps)),' '.join(sorted(hosts)),' '.join(direct),'References only. See family for exercised paths and remaining checks.'])
    pattern=r'<(?:a |button\b|input\b|summary\b|select\b|textarea\b|option\b|form\b)|createElement\(["\'](?:a|button|input|select|textarea|summary|option|form)["\']\)|addEventListener\(["\'](?:click|change|input|submit|keydown|pointerdown|touchstart)["\']'
    for hit in re.finditer(pattern,src):
        i=hit.start()
        controls.append([key,module,src.count('\n',0,i)+1,'template or binding',hit[0],'',safe(compact(src[max(src.rfind('\n',0,i)+1,i-45):i+150])),'','','Source site only. Exercise generated states separately.'])
write('routes',routes)
write('controls',controls)
write('engines',engines)
