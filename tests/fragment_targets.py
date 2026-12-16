"""Verify a local anchor or an exact comparison URL handled by the target page."""
import re
from urllib.parse import parse_qsl, unquote, urlsplit


def has_fragment(fragment, tags):
    value = unquote(fragment)
    if any(attrs.get('id') == value for _, attrs in tags):
        return True
    if value.startswith('q='):
        values = parse_qsl(fragment, keep_blank_values=True)
        return (len(values) == 1 and values[0][0] == 'q' and 0 < len(values[0][1].strip()) <= 120
                and not re.search(r'[\x00-\x1f\x7f]', values[0][1])
                and any(tag == 'script' and urlsplit(attrs.get('src', '')).path == '/assets/js/printing-identifier.js'
                        for tag, attrs in tags))
    if value.startswith('v=1&set='):
        fields = parse_qsl(fragment, keep_blank_values=True)
        return (len(fields) == 3 and [key for key, _ in fields] == ['v', 'set', 'number']
                and bool(re.fullmatch(r'[a-z\d]{2,8}', fields[1][1]))
                and 0 < len(fields[2][1]) <= 32
                and all(char.isalnum() or char in '★†‡•+-/.' for char in fields[2][1])
                and any(tag == 'script' and urlsplit(attrs.get('src', '')).path == '/assets/js/printing-identifier.js'
                        for tag, attrs in tags))
    if not value.startswith('compare=v1:'):
        return False
    records = value.removeprefix('compare=v1:').split(',')
    item = r'[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}~(?:nonfoil|foil|etched)'
    return (1 <= len(records) <= 4 and len(records) == len(set(records))
            and all(re.fullmatch(item, record) for record in records)
            and any(tag == 'script' and urlsplit(attrs.get('src', '')).path == '/assets/js/comparisons.js'
                    for tag, attrs in tags))
