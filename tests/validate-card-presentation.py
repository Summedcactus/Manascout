"""Focused, dependency-free structural checks; never a visual/browser claim."""
from pathlib import Path
from html.parser import HTMLParser
import json
import re

ROOT = Path(__file__).resolve().parents[1]
html = (ROOT / 'index.html').read_text()
home = (ROOT / 'assets/css/home.css').read_text()
physical = (ROOT / 'assets/css/printing-presentation.css').read_text()
app = (ROOT / 'assets/js/app.js').read_text()


class ArtworkStructure(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.stack, self.image_urls, self.layers = [], {}, set()
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        ancestors = [item[1] for item in self.stack]
        if attrs.get('id') in ['card-week-image']:
            assert any('weekly-card-face' in a.get('class', '').split() for a in ancestors)
            self.image_urls[attrs['id']] = attrs.get('src') or attrs.get('href')
        if set(attrs.get('class', '').split()) & {'ms-physical-reflection', 'ms-physical-edge'}:
            assert any(a.get('id') == 'weekly-card-shell' for a in ancestors)
            assert any('weekly-card-face' in a.get('class', '').split() for a in ancestors)
            assert any('weekly-card-float' in a.get('class', '').split() for a in ancestors)
            self.layers.update(attrs['class'].split())
        if tag not in {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'}:
            self.stack.append((tag, attrs))

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        self.handle_endtag(tag)

    def handle_endtag(self, tag):
        assert self.stack and self.stack.pop()[0] == tag


structure = ArtworkStructure(html)
card = json.loads((ROOT / 'docs/research/growth-46-printings.json').read_text())['records']['msh/394']
assert card['image_uris']['normal'] == structure.image_urls['card-week-image']
assert 'ms-physical-edge' in structure.layers
assert 'ms-physical-reflection' in structure.layers


def validate_css(text):
    text = re.sub(r'/\*.*?\*/', '', text, flags=re.S)
    position = 0
    while text[position:].strip():
        opening = text.index('{', position)
        header = text[position:opening].strip()
        assert header, 'Missing rule header'
        depth, end = 1, opening + 1
        while depth and end < len(text):
            depth += (text[end] == '{') - (text[end] == '}')
            end += 1
        assert not depth, ('Unbalanced rule', header)
        body = text[opening + 1:end - 1]
        if header.startswith(('@media', '@keyframes', '@supports')):
            validate_css(body)
        else:
            for declaration in body.split(';'):
                if declaration.strip():
                    assert re.match(r'^\s*(--[\w-]+|[a-z-]+)\s*:', declaration), declaration
        position = end


validate_css(home)
validate_css(physical)
keyframes = re.findall(r'@keyframes\s+([\w-]+)', home)
assert len(keyframes) == len(set(keyframes)), 'Duplicate homepage keyframes'
feature = re.search(r'<article[^>]+id="card-of-the-week"[^>]*>[\s\S]*?</article>', html)[0]
assert f'data-weekly-set="{card["set"]}"' in feature
assert f'data-weekly-number="{card["collector_number"]}"' in feature
assert 'href="https://scryfall.com/card/msh/394/doctor-doom"' in feature
assert 'Larry Lieber &amp; Vince Colletta' in feature and 'TRADITIONAL FOIL · MYTHIC RARE' in feature
assert 'perspective: 950px' in physical and 'rotateX(var(--rx' in physical and 'rotateY(var(--ry' in physical
eldrazi = home.split('/* Week 007', 1)[1]
assert 'saturate(' not in eldrazi and 'brightness(' not in eldrazi
assert all(float(radius) <= 8 for radius in re.findall(r'blur\(([0-9.]+)px\)', eldrazi))
for block in re.findall(r'@keyframes ms(?:Weekly|Void)[^\{]*\{(.*?)(?=\n(?:@|/|\.)|$)', eldrazi, re.S):
    assert 'filter:' not in block, 'Decorative filters must remain static'
assert 'morgul-window' not in html and 'card-week-light-map' not in html
assert 'class="ms-physical-reflection"' in html and 'class="ms-physical-edge"' in html
assert 'touch-action: pan-y pinch-zoom' in physical
assert 'animation-play-state: paused' in home
assert 'data-weekly-effects-paused="true"' not in html
assert 'data-weekly-art-ready="false"' in html
assert 'prefers-reduced-motion:reduce' in physical and '.ms-face-turner { transition: none !important; }' in physical
assert 'backface-visibility: hidden' in physical and 'rotateY(180deg)' in physical
assert 'width: 44px; height: 44px;' in physical and ':focus-visible' in physical
assert not re.search(r'createElement\(\s*["\']style["\']', app)
assert 'ms-finish-control' not in app and 'ms-thumb-toggle' not in app and 'data-ms-finish-toggle' not in app
print('PASS homepage/shared-preview CSS structure, unique keyframes, exact featured printing, preserved 3D, conditional overlays, motion and touch/focus structure')
print('LIMITATION: no pixels, native 3D compositing or Android performance are verified here. Traditional foil is a restrained digital illustration; physical reflectivity and native touch scrolling need owner review.')
