import type { Source } from './types';

// The first page of a source: the paper's own page when its PDF is saved here, otherwise the saved text set as a page.
export type Cover = {canvas: HTMLCanvasElement; url: string; pages: number; original: boolean};

export const KINDS: Record<string, string> = {brief: 'Reading brief', paper: 'Paper', note: 'Research note', web: 'Web page'};
const WIDTH = 900, HEIGHT = 1273;
const covers = new Map<string, Promise<Cover>>();

export function openPdf(url: string) {
  const loading = Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  return loading.then(([pdfjs, worker]) => {pdfjs.GlobalWorkerOptions.workerSrc = worker.default; return pdfjs.getDocument({url});});
}

async function firstPage(source: Source): Promise<Cover> {
  const task = await openPdf(`/api/sources/${source.id}/original`);
  try {
    const pdf = await task.promise, page = await pdf.getPage(1);
    const viewport = page.getViewport({scale: WIDTH / page.getViewport({scale: 1}).width});
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH; canvas.height = Math.round(viewport.height);
    await page.render({canvas, viewport}).promise;
    return {canvas, url: await toUrl(canvas), pages: pdf.numPages, original: true};
  } finally {void task.destroy();}
}

async function typeset(source: Source): Promise<Cover> {
  await document.fonts.load('500 60px "Host Grotesk Variable"');
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d')!;
  canvas.width = WIDTH; canvas.height = HEIGHT;
  c.fillStyle = '#fff'; c.fillRect(0, 0, WIDTH, HEIGHT);
  c.direction = /[\u0590-\u08ff]/.test(source.title) ? 'rtl' : 'ltr';
  const left = 92, right = WIDTH - 92, x = c.direction === 'rtl' ? right : left;
  c.textAlign = 'start'; c.textBaseline = 'alphabetic';
  c.fillStyle = '#5c6468'; c.font = '500 25px "Host Grotesk Variable", sans-serif';
  c.fillText(KINDS[source.kind] ?? 'Source', x, 118);
  const write = (text: string, y: number, line: number, limit: number) => {
    for (const paragraph of text.split(/\n+/)) {
      let row = '';
      for (const word of paragraph.split(/\s+/)) {
        if (row && c.measureText(row + ' ' + word).width > right - left) {
          if (y > limit) return y;
          c.fillText(row, x, y); y += line; row = word;
        } else row = row ? row + ' ' + word : word;
      }
      if (y > limit) return y;
      c.fillText(row, x, y); y += line * 1.3;
    }
    return y;
  };
  c.fillStyle = '#14181a'; c.font = '500 66px "Host Grotesk Variable", sans-serif'; c.letterSpacing = '-2px';
  const below = write(source.title, 226, 74, 520);
  c.letterSpacing = '0px'; c.fillStyle = '#2f373a'; c.font = '400 31px "Host Grotesk Variable", sans-serif';
  write(source.text, below + 34, 47, HEIGHT - 110);
  return {canvas, url: await toUrl(canvas), pages: 1, original: false};
}

// Small sheets are drawn from a smaller picture; scaling the large one in the page makes fine print break up.
async function toUrl(page: HTMLCanvasElement) {
  const small = document.createElement('canvas'), c = small.getContext('2d')!;
  small.width = 480; small.height = Math.round(480 * page.height / page.width);
  c.imageSmoothingQuality = 'high'; c.drawImage(page, 0, 0, small.width, small.height);
  return new Promise<string>(done => small.toBlob(blob => done(blob ? URL.createObjectURL(blob) : ''), 'image/webp', .92));
}

export function cover(source: Source) {
  const key = `${source.id}/${!!source.original_saved}`;
  if (!covers.has(key)) covers.set(key, source.original_saved ? firstPage(source).catch(() => typeset(source)) : typeset(source));
  return covers.get(key)!;
}
