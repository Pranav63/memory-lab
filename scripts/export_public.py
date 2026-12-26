"""Prepare the read-only public copy of the lab.

    cd frontend && npm run build && cd ..      # and keep ./start.sh running, for the graph
    .venv/bin/python scripts/export_public.py
    cd artifacts/public && npx vercel deploy --prod

Everything that goes public is named here: original reading briefs and notes, a few saved answers and
study materials made from them, and the real Graphiti graph as saved JSON.
"""
import json
import re
import shutil
import sqlite3
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'artifacts/public'
SOURCES = ['17de83f753fa', 'df1ad136146c', 'da881902c285', 'a34d229953a3', 'e120426d8a52', 'a6ce651653f9']
HISTORY = ['f36176085b1d', '764524459e83', '0f8e4095b85a', 'd9e501cb82b6', '170897fb9f42',  # answers
           '3e0f5ef41f0a', '009139fe5a71',  # comparisons
           '514575fcdee5', '819505f5c5e4', '20d2e1889066']  # study materials
ORIGINALS = ['df1ad136146c', 'a34d229953a3']  # shown on the desk by their real first page, loaded from arXiv
BACKEND = ['__init__.py', 'config.py', 'public.py', 'reader.py', 'research.py', 'store.py']
PRIVATE = re.compile(rb'/Users/|/home/|sk-[A-Za-z0-9_-]{8}|gsk_|tvly-|Bearer |[\w.]+@[\w-]+\.(?:com|ae|org|net)')


def snapshot(folder):
    marks = lambda ids: ','.join('?' * len(ids))
    with sqlite3.connect(ROOT / 'artifacts/lab.sqlite3') as live, sqlite3.connect(folder / 'lab.sqlite3') as db:
        live.backup(db)
        for table, ids in [('sources', SOURCES), ('history', HISTORY)]:
            found = {row[0] for row in db.execute(f'SELECT id FROM {table} WHERE id IN ({marks(ids)})', ids)}
            if missing := set(ids) - found:
                raise SystemExit(f'Not in the {table} table: {sorted(missing)}')
        db.execute(f'DELETE FROM reviews WHERE artifact_id NOT IN ({marks(HISTORY)})', HISTORY)
        db.execute(f'DELETE FROM history WHERE id NOT IN ({marks(HISTORY)})', HISTORY)
        db.execute(f'DELETE FROM search WHERE id IN (SELECT id FROM chunks WHERE source_id NOT IN ({marks(SOURCES)}))', SOURCES)
        for table in ['memories', 'chunks', 'source_origins']:
            db.execute(f'DELETE FROM {table} WHERE source_id NOT IN ({marks(SOURCES)})', SOURCES)
        db.execute(f'DELETE FROM sources WHERE id NOT IN ({marks(SOURCES)})', SOURCES)
        db.commit()
        db.execute('PRAGMA journal_mode=DELETE')
        db.execute('VACUUM')  # Deleted rows would otherwise stay readable in the file.
    live.close()
    db.close()
    graph = json.load(urlopen('http://127.0.0.1:8020/api/graph'))
    if graph['status'] != 'ready' or not graph['nodes']:
        raise SystemExit('The graph is not ready. Start the lab with ./start.sh first.')
    (folder / 'graph.json').write_text(json.dumps(graph, ensure_ascii=False))
    (folder / 'originals.json').write_text(json.dumps(ORIGINALS))
    for file in folder.iterdir():
        if found := PRIVATE.search(file.read_bytes()):
            raise SystemExit(f'{file.name} holds something private near byte {found.start()}.')


def main():
    dist = ROOT / 'frontend/dist'
    if not (dist / 'index.html').exists():
        raise SystemExit('Build the frontend first: cd frontend && npm run build')
    # Keep .vercel, which links the folder to its project.
    for old in OUT.glob('*'):
        if old.name != '.vercel':
            shutil.rmtree(old) if old.is_dir() else old.unlink()
    for name in ['api', 'backend', 'snapshot']:
        (OUT / name).mkdir(parents=True)
    snapshot(OUT / 'snapshot')
    shutil.copytree(dist, OUT / 'public')
    for name in BACKEND:
        shutil.copy(ROOT / 'backend' / name, OUT / 'backend' / name)
    (OUT / 'api/index.py').write_text('from backend.public import create_app\n\napp = create_app()\n')
    (OUT / 'requirements.txt').write_text('fastapi>=0.115,<1\nhttpx>=0.28,<1\npython-dotenv>=1,<2\n')
    (OUT / 'vercel.json').write_text(json.dumps({
        'framework': None, 'buildCommand': '', 'outputDirectory': 'public',
        'rewrites': [{'source': '/api/(.*)', 'destination': '/api/index'}],
        'headers': [
            {'source': '/(.*)', 'headers': [
                {'key': 'X-Content-Type-Options', 'value': 'nosniff'},
                {'key': 'X-Frame-Options', 'value': 'DENY'},
                {'key': 'Referrer-Policy', 'value': 'strict-origin-when-cross-origin'}]},
            {'source': '/assets/(.*)', 'headers': [{'key': 'Cache-Control', 'value': 'public, max-age=31536000, immutable'}]}],
    }, indent=2))
    print(f'Public copy written to {OUT}')


if __name__ == '__main__':
    main()
