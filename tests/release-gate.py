"""Run the matching release checks from the project root. Any missing dependency fails the gate."""
import argparse
import functools
import http.server
from pathlib import Path
import subprocess
import sys
import threading

parser = argparse.ArgumentParser()
parser.add_argument('stage', choices=('core', 'browser', 'live', 'all'))
parser.add_argument('--out', type=Path, required=True)
parser.add_argument('--art', type=Path, help='Directory of reviewed Scryfall scans named by UUID.jpg')
args = parser.parse_args()
args.out.mkdir(exist_ok=True, parents=True)

def run(name, *params):
    subprocess.run([sys.executable, 'tests/' + name + '.py', *params], check=True)

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *unused):
        pass

if args.stage in ('all', 'core'):
    run('run-deck-studio')
    run('mutation-integrity')
if args.stage in ('all', 'browser'):
    handler = functools.partial(Quiet, directory=Path.cwd())
    with http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
        worker = threading.Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            art = ['--art', args.art] if args.art else []
            run('browser-integrity', '--base', f'http://127.0.0.1:{server.server_port}',
                '--out', args.out / 'frames', *art)
        finally:
            server.shutdown()
            worker.join()
if args.stage in ('all', 'live'):
    run('live-integrity', args.out / 'live')
