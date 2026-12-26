import json

from fastapi.testclient import TestClient

from backend.public import create_app
from backend.store import Store


def public_client(folder):
    store = Store(folder / 'lab.sqlite3')
    paper = store.add_source('Violet memory brief', 'brief', 'https://arxiv.org/abs/2501.13956', 'Violet memory keeps evidence citations beside every saved finding.')
    store.add_source('Notebook', 'note', '', 'Keep the violet question fixed across conditions.')
    store.add_memory(paper['id'], 'Violet memory must retain its evidence citations.')
    store.save_history('research', {'question': 'An earlier question'})
    with store.connect() as db:
        db.execute('PRAGMA wal_checkpoint(TRUNCATE)')
    (folder / 'graph.json').write_text(json.dumps({'nodes': [], 'edges': [], 'status': 'ready'}))
    (folder / 'originals.json').write_text('[]')
    return TestClient(create_app(folder)), store, paper


def test_public_copy_answers_without_storing_the_question(tmp_path):
    client, store, _ = public_client(tmp_path)
    before = (tmp_path / 'lab.sqlite3').read_bytes()
    answer = client.post('/api/research', json={'question': 'What does violet memory keep?'}).json()
    assert {c['kind'] for c in answer['contexts']} == {'finding', 'brief', 'note'}
    assert answer['warnings'] == ['This public copy searches by keywords. The full lab also uses local embeddings and a Graphiti graph.']
    run = client.post('/api/experiments', json={'question': 'What does violet memory keep?'}).json()
    assert [len(c['contexts']) for c in run['conditions']] == [0, 2, 3]
    assert [h['question'] for h in client.get('/api/history').json()] == ['An earlier question']
    assert (tmp_path / 'lab.sqlite3').read_bytes() == before


def test_public_copy_refuses_everything_that_writes_or_spends(tmp_path):
    client, _, paper = public_client(tmp_path)
    for change in [{'provider': 'gpt'}, {'provider': 'local'}, {'use_web': True}, {'question': 'x' * 1001}]:
        assert client.post('/api/research', json={'question': 'What is violet memory?', **change}).status_code == 422
    for path in ['/api/sources', '/api/sources/upload', '/api/memories', '/api/web/search', '/api/web/import', '/api/studio',
                 '/api/models/refresh', f'/api/sources/{paper["id"]}/embed']:
        assert client.post(path, json={}).status_code in (404, 405), path


def test_public_copy_sends_the_reader_to_arxiv(tmp_path):
    client, store, paper = public_client(tmp_path)
    response = client.get(f'/api/sources/{paper["id"]}/original', follow_redirects=False)
    assert response.headers['location'] == 'https://arxiv.org/pdf/2501.13956'
    note = next(s for s in store.sources() if s['kind'] == 'note')
    assert client.get(f'/api/sources/{note["id"]}/original').status_code == 404
