"""Analyse authored guide prose independently of shared functional markup."""
import argparse
from collections import Counter, defaultdict
from html.parser import HTMLParser
import itertools
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
VOID = set("area base br col embed hr img input link meta param source track wbr".split())
WORDS = re.compile(r"[^\W_]+", re.UNICODE)
BLOCKS = {"p", "h1", "h2", "h3", "h4", "figcaption", "dd", "li"}
INTERFACE = {"results", "guide-sticky", "guide-jump-links", "guide-byline", "eyebrow",
             "guide-image-error", "printings-status", "status", "sr-only", "guide-skip"}
FILLER = re.compile(r"\b(?:worth noting|as mentioned (?:above|earlier)|in (?:the )?world of magic|at the end of the day|"
                    r"whether you(?:’|')re (?:a|an) (?:collector|player)|has something for everyone|"
                    r"adds (?:a|an) (?:unique|interesting) (?:touch|twist|dimension)|this guide (?:will|aims to))\b", re.I)


class Editorial(HTMLParser):
    """Keep paragraph boundaries and omit known chrome while retaining source links."""
    def __init__(self, html):
        super().__init__(convert_charrefs=True)
        self.stack = []
        self.blocks = []
        self.links = set()
        self.ids = set()
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        parent = self.stack[-1] if self.stack else {}
        inside = tag == "main" or parent.get("inside", False)
        classes = set(attrs.get("class", "").split())
        section_id = attrs.get("aria-labelledby", "")
        skip = (parent.get("skip") or tag in {"script", "style", "footer", "nav", "header", "noscript"}
                or bool(classes & INTERFACE) or "data-guide-static" in attrs
                or section_id == "collector-printings" or section_id.endswith("-printings-heading")
                or attrs.get("id") in {"printings-container", "collector-printings"})
        sources = parent.get("sources") or "sources" in section_id or "bibliography" in section_id
        if inside and not skip:
            if tag == "a" and attrs.get("href"):
                self.links.add(attrs["href"])
            if attrs.get("data-printing-id"):
                self.ids.add(attrs["data-printing-id"])
        if tag in VOID:
            return
        block = (tag, [], bool(sources)) if tag in BLOCKS and not skip and inside else None
        self.stack.append(dict(tag=tag, inside=inside, skip=skip, sources=sources, block=block,
                               opening="hero-copy" in classes))

    def handle_endtag(self, tag):
        for index in range(len(self.stack) - 1, -1, -1):
            if self.stack[index]["tag"] == tag:
                for entry in reversed(self.stack[index:]):
                    if block := entry["block"]:
                        body = " ".join("".join(block[1]).split())
                        if body:
                            self.blocks.append(dict(kind=block[0], text=body, source=block[2],
                                                    opening=entry["opening"]))
                del self.stack[index:]
                return

    def handle_data(self, data):
        if self.stack and not self.stack[-1]["skip"]:
            for entry in reversed(self.stack):
                if entry["block"]:
                    entry["block"][1].append(data)
                    break


def words(text):
    return WORDS.findall(text.casefold())


def shingles(tokens, width):
    return set(zip(*(tokens[offset:] for offset in range(width))))


def similarity(left, right):
    return len(left & right) / max(1, len(left | right))


def analysis(pages):
    paragraphs, documents, headings, openings, filler = [], {}, defaultdict(list), defaultdict(set), []
    for slug, page in pages.items():
        prose = []
        for block in page.blocks:
            kind, body = block["kind"], block["text"]
            if block["source"]:
                continue
            if body.startswith(("The live explorer may highlight a ManaScout Pick.",
                                "Use the shared set, language and finish filters",
                                "Filter by set, language and finish, then select")):
                continue
            tokens = words(body)
            if kind in {"h2", "h3", "h4"}:
                headings[" ".join(tokens)].append(slug)
            if kind in {"p", "dd"} and len(tokens) >= 15:
                paragraphs.append((slug, body, " ".join(tokens), shingles(tokens, 3)))
                prose.extend(tokens)
                for sentence in re.split(r"(?<=[.!?])\s+", body):
                    start = words(sentence)[:5]
                    if len(start) == 5:
                        openings[" ".join(start)].add(slug)
                for hit in FILLER.finditer(body):
                    filler.append(dict(slug=slug, phrase=hit[0], paragraph=body))
        documents[slug] = shingles(prose, 5)
    exact = defaultdict(list)
    index = defaultdict(list)
    near = []
    for row, (slug, body, normal, pieces) in enumerate(paragraphs):
        exact[normal].append((slug, body))
        candidates = set()
        for piece in pieces:
            candidates.update(index[piece])
            index[piece].append(row)
        for candidate in sorted(candidates):
            other, other_body, other_normal, other_pieces = paragraphs[candidate]
            if other != slug and other_normal != normal:
                score = similarity(pieces, other_pieces)
                if score >= .72:
                    near.append(dict(guides=[other, slug], score=round(score, 3), paragraphs=[other_body, body]))
    site = sorted(((round(similarity(a, b), 3), x, y)
                   for (x, a), (y, b) in itertools.combinations(documents.items(), 2)), reverse=True)
    return {
        "guides": len(pages),
        "eligible_paragraphs": len(paragraphs),
        "repeated_headings": {key: sorted(set(values)) for key, values in sorted(headings.items())
                              if len(set(values)) >= 3},
        "exact_duplicate_paragraphs": [
            dict(paragraph=rows[0][1], guides=sorted({slug for slug, _ in rows}))
            for rows in exact.values() if len({slug for slug, _ in rows}) >= 2],
        "near_duplicate_paragraphs": sorted(near, key=lambda row: -row["score"]),
        "repeated_sentence_openings": {key: sorted(values) for key, values in sorted(openings.items())
                                       if len(values) >= 4},
        "possible_filler": filler,
        "highly_similar_pairs": [{"score": score, "guides": [x, y]} for score, x, y in site if score >= .35],
        "highest_pairs": [{"score": score, "guides": [x, y]} for score, x, y in site[:12]],
    }


def load_pages():
    return {path.parent.name: Editorial(path.read_text()) for path in sorted((ROOT / "card").glob("*/index.html"))}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, help="Write JSON here. Standard output by default.")
    args = parser.parse_args()
    result = json.dumps(analysis(load_pages()), ensure_ascii=False, indent=2) + "\n"
    if args.output:
        args.output.write_text(result)
    else:
        print(result, end="")


if __name__ == "__main__":
    main()
