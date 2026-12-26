"""The public copy of the lab: one shipped snapshot that can be read and searched, never changed.

Only the routes below exist. There is no key, no model, no upload and no web search, and a question
is answered without being stored. scripts/export_public.py prepares the snapshot.
"""
import json
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Literal
from uuid import uuid4

from fastapi import FastAPI, HTTPException
from fastapi.responses import JSONResponse, RedirectResponse
from pydantic import BaseModel, Field

from .config import Settings
from .reader import arxiv_pdf
from .research import compare, research
from .store import Store, now

SNAPSHOT = Path(__file__).resolve().parents[1] / 'snapshot'
KEYWORDS_ONLY = 'This public copy searches by keywords. The full lab also uses local embeddings and a Graphiti graph.'


class SavedStore(Store):
    def __init__(self, path):
        self.path = path

    @contextmanager
    def connect(self):
        db = sqlite3.connect(f'file:{self.path}?mode=ro&immutable=1', uri=True)
        db.row_factory = sqlite3.Row
        try:
            yield db
        finally:
            db.close()


class NoGraph:
    """Embeddings and the graph need services that only run on a researcher's own machine."""
    @property
    def embedder(self):
        return self

    async def create(self, question):
        raise ValueError('No embedder in the public copy.')

    async def search(self, question, memories):
        raise RuntimeError('No graph service in the public copy.')


class Question(BaseModel):
    question: str = Field(min_length=3, max_length=1000)
    mode: Literal['none', 'sources', 'memory'] = 'memory'
    provider: Literal['evidence'] = 'evidence'
    use_web: Literal[False] = False
    expected_source_ids: list[str] = Field(default_factory=list, max_length=20)


def honest(result):
    return {**result, 'warnings': [KEYWORDS_ONLY] if result['warnings'] else []}


def create_app(snapshot=SNAPSHOT):
    store, graph, settings = SavedStore(snapshot / 'lab.sqlite3'), NoGraph(), Settings()
    app = FastAPI(title='Research Memory Lab, public copy', docs_url=None, redoc_url=None, openapi_url=None)

    def check(data):
        if len(data.question.strip()) < 3:
            raise HTTPException(422, 'Write a research question with at least three characters.')
        if any(not store.source(source_id) for source_id in data.expected_source_ids):
            raise HTTPException(422, 'Expected evidence must refer to existing sources.')
        return data.question.strip()

    @app.get('/api/config')
    def config():
        return {'read_only': True, 'web': {'provider': 'Tavily', 'configured': False},
                'providers': [{'id': 'evidence', 'name': 'Evidence preview', 'model': 'Retrieved excerpts · no generation', 'configured': True}],
                'embedding': {'model': settings.embedding_model, 'configured': False},
                'graph': {'engine': 'Graphiti 0.30.2 · FalkorDB 4.22.0', 'extraction_model': settings.graph_model, 'configured': False}}

    @app.get('/api/sources')
    def sources():
        saved = json.loads((snapshot / 'originals.json').read_text())
        return [{**s, 'has_original': bool(arxiv_pdf(s['url'])), 'original_saved': s['id'] in saved} for s in store.sources()]

    @app.get('/api/sources/{source_id}/original')
    def original(source_id: str):
        # The reader loads the paper from arXiv itself; this copy does not redistribute it.
        source = store.source(source_id)
        url = arxiv_pdf(source['url']) if source else None
        if not url:
            raise HTTPException(404, 'Original PDF unavailable.')
        return RedirectResponse(url)

    @app.get('/api/memories')
    def memories():
        return store.memories()

    @app.get('/api/graph')
    def graph_view():
        return json.loads((snapshot / 'graph.json').read_text())

    @app.get('/api/history')
    def history(kind: str | None = None):
        return store.history(kind)

    @app.get('/api/history/{run_id}/export')
    def export(run_id: str):
        run = store.history_item(run_id)
        if not run:
            raise HTTPException(404, 'Saved run not found.')
        return JSONResponse(run, headers={'Content-Disposition': f'attachment; filename="memory-lab-{run["id"]}.json"'})

    @app.get('/api/studio/{artifact_id}/reviews')
    def reviews(artifact_id: str):
        return store.reviews(artifact_id)

    @app.post('/api/research')
    async def ask(data: Question):
        result = await research(store, graph, settings, check(data), data.mode, 'evidence', data.expected_source_ids)
        return {**honest(result), 'id': uuid4().hex[:12], 'created_at': now()}

    @app.post('/api/experiments')
    async def experiment(data: Question):
        result = await compare(store, graph, settings, check(data), 'evidence', data.expected_source_ids)
        return {**result, 'conditions': [honest(c) for c in result['conditions']], 'id': uuid4().hex[:12], 'created_at': now()}

    return app
