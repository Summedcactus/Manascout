"""Verify a local anchor or an exact comparison URL handled by the target page."""
import re
from urllib.parse import unquote, urlsplit


def has_fragment(fragment, tags):
    value = unquote(fragment)
    if any(attrs.get('id') == value for _, attrs in tags):
        return True
    if not value.startswith('compare=v1:'):
        return False
    records = value.removeprefix('compare=v1:').split(',')
    item = r'[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}~(?:nonfoil|foil|etched)'
    return (1 <= len(records) <= 4 and len(records) == len(set(records))
            and all(re.fullmatch(item, record) for record in records)
            and any(tag == 'script' and urlsplit(attrs.get('src', '')).path == '/assets/js/comparisons.js'
                    for tag, attrs in tags))
