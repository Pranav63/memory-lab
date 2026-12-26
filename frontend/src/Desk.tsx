import { useEffect, useRef } from 'react';
import { BoxGeometry, CanvasTexture, Color, DoubleSide, BackSide, Group, HemisphereLight, Mesh, MeshStandardMaterial, NoToneMapping, PerspectiveCamera, PlaneGeometry, CapsuleGeometry, PCFShadowMap, Raycaster, RepeatWrapping, Scene, SpotLight, SRGBColorSpace, Vector2, WebGLRenderer } from 'three';
import type { Texture } from 'three';
import { cover } from './pages';
import type { Source } from './types';

export type Cited = {id: string; pages: (number | null)[]};
type Props = {sources: Source[]; cited: Cited[] | null; busy: boolean; focus: string | null; still: boolean; look: string; open: (id: string) => void};

// One unit is 100 CSS pixels on the desk surface, so sheets can be placed against the page layout.
const UNIT = 100;
const KEYS = ['x', 'y', 'z', 'tilt', 'turn', 'size', 'curl', 'flag'] as const;
type Pose = Record<typeof KEYS[number], number>;
type Doc = {id: string; group: Group; sheet: Mesh<PlaneGeometry, MeshStandardMaterial>; flags: Group; aspect: number; seed: number; drawn: number; now: Pose; aim: Pose; speed: Pose; key: string};

function noise(size: number, low: number, scale = 1) {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d')!;
  canvas.width = canvas.height = size;
  const image = c.createImageData(size, size);
  for (let i = 0; i < image.data.length; i += 4) {const v = low + Math.random() * (255 - low); image.data[i] = image.data[i + 1] = image.data[i + 2] = v; image.data[i + 3] = 255;}
  c.putImageData(image, 0, 0);
  c.globalAlpha = .5; c.drawImage(canvas, 0, 0, size / 3, size / 3, 0, 0, size, size);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping; texture.repeat.setScalar(scale);
  return texture;
}

function pageEdges() {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d')!;
  canvas.width = 4; canvas.height = 64;
  for (let y = 0; y < 64; y++) {const v = 176 + Math.random() * 70; c.fillStyle = `rgb(${v},${v},${v - 3})`; c.fillRect(0, y, 4, 1);}
  const texture = new CanvasTexture(canvas); texture.colorSpace = SRGBColorSpace;
  return texture;
}

function createDesk(host: HTMLElement, first: Props) {
  const renderer = new WebGLRenderer({antialias: true, powerPreference: 'high-performance'});
  renderer.toneMapping = NoToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
  host.append(renderer.domElement);
  const scene = new Scene(), camera = new PerspectiveCamera(24, 1, 1, 200), hand = new Raycaster(), pointer = new Vector2(9, 9);
  const fibre = noise(256, 150, 3), felt = noise(256, 60, 14);
  const desk = new Mesh(new PlaneGeometry(1, 1), new MeshStandardMaterial({roughness: .96, bumpMap: felt, bumpScale: .5}));
  desk.receiveShadow = true;
  const sky = new HemisphereLight('#ffffff', '#ffffff', 1);
  // Several lamps in a small cluster give a soft shadow edge that widens as a sheet is lifted.
  const lamps = Array.from({length: 5}, () => {const lamp = new SpotLight('#ffffff', 1, 0, .5, 1, 0); lamp.castShadow = true; lamp.shadow.mapSize.setScalar(1024); lamp.shadow.radius = 2.4; lamp.shadow.bias = -.0006; return lamp;});
  scene.add(desk, sky, ...lamps, ...lamps.map(l => l.target));
  const plain = new MeshStandardMaterial({color: '#fbfbf9', roughness: .92, bumpMap: fibre, bumpScale: .25, side: DoubleSide});
  const edge = new MeshStandardMaterial({map: pageEdges(), roughness: .95});
  const steel = new MeshStandardMaterial({color: '#b9bfc4', roughness: .28, metalness: .75});
  let props = first, docs: Doc[] = [], width = 1, height = 1, hovered: string | null = null, frame = 0, last = 0, clock = 0, gone = false, marker = '#ffe14d';
  const flagTextures = new Map<string, Texture>();

  function flagFace(label: string) {
    const key = marker + label;
    if (!flagTextures.has(key)) {
      const canvas = document.createElement('canvas'), c = canvas.getContext('2d')!;
      canvas.width = 220; canvas.height = 84; c.fillStyle = marker; c.fillRect(0, 0, 220, 84);
      c.fillStyle = '#17191a'; c.font = '600 46px "Host Grotesk Variable", sans-serif'; c.textAlign = 'right'; c.textBaseline = 'middle'; c.fillText(label, 200, 45);
      const texture = new CanvasTexture(canvas); texture.colorSpace = SRGBColorSpace; texture.anisotropy = 8;
      flagTextures.set(key, texture);
    }
    return flagTextures.get(key)!;
  }

  function curl(doc: Doc) {
    if (Math.abs(doc.drawn - doc.now.curl) < .002) return;
    doc.drawn = doc.now.curl;
    const at = doc.sheet.geometry.attributes.position, h = doc.aspect;
    for (let i = 0; i < at.count; i++) {
      const u = at.getX(i) + .5, v = at.getY(i) / h + .5;
      const corner = Math.max(0, u * .75 + (1 - v) - 1.22), other = Math.max(0, (1 - u) + (1 - v) * .8 - 1.38), wave = Math.sin(u * 3.1 + doc.seed) * Math.sin(v * 2.6 + doc.seed * 2);
      at.setZ(i, doc.drawn * (corner ** 1.8 * .36 + other ** 1.8 * .16 + .007 + wave * .004));
    }
    at.needsUpdate = true; doc.sheet.geometry.computeVertexNormals();
  }

  function build(source: Source, seed: number): Doc {
    const group = new Group(), aspect = 1.414;
    const sheet = new Mesh(new PlaneGeometry(1, aspect, 22, 30), new MeshStandardMaterial({color: '#ffffff', roughness: .9, bumpMap: fibre, bumpScale: .2}));
    const back = new Mesh(sheet.geometry, plain.clone()); back.material.side = BackSide;
    sheet.castShadow = sheet.receiveShadow = back.receiveShadow = true;
    const flags = new Group(); group.add(sheet, back, flags); scene.add(group);
    const start: Pose = {x: 0, y: -height / UNIT, z: 0, tilt: 0, turn: 0, size: 2, curl: 1, flag: 0};
    const doc: Doc = {id: source.id, key: `${source.id}/${!!source.original_saved}`, group, sheet, flags, aspect, seed, drawn: -1, now: {...start}, aim: {...start}, speed: Object.fromEntries(KEYS.map(k => [k, 0])) as Pose};
    void cover(source).then(face => {
      if (gone) return;
      const map = new CanvasTexture(face.canvas); map.colorSpace = SRGBColorSpace; map.anisotropy = renderer.capabilities.getMaxAnisotropy();
      sheet.material.map = map; sheet.material.needsUpdate = true;
      const h = face.canvas.height / face.canvas.width;
      if (Math.abs(h - doc.aspect) > .01) {const old = sheet.geometry; doc.aspect = h; doc.drawn = -1; sheet.geometry = back.geometry = new PlaneGeometry(1, h, 22, 30); old.dispose();}
      const depth = Math.min(.04, face.pages * .0016);
      if (face.pages > 1) {
        const block = new Mesh(new BoxGeometry(.992, h * .994, depth), [edge, edge, edge, edge, plain, plain]);
        block.position.z = depth / 2; block.castShadow = block.receiveShadow = true;
        const loose = new Mesh(new PlaneGeometry(1, h), plain); loose.rotation.z = .008 * (seed % 2 ? 1 : -1); loose.position.set(.004, -.003, depth * .6); loose.receiveShadow = true;
        const staple = new Mesh(new CapsuleGeometry(.0028, .034, 4, 8), steel); staple.position.set(-.45, h / 2 - .045, depth + .016); staple.rotation.z = -.75;
        group.add(block, loose, staple);
      }
      sheet.position.z = back.position.z = depth; flags.position.z = depth * .7;
      wake();
    });
    return doc;
  }

  function flag(doc: Doc, pages: (number | null)[], total: number) {
    for (const old of [...doc.flags.children]) {doc.flags.remove(old); (old as Mesh<PlaneGeometry, MeshStandardMaterial>).geometry.dispose();}
    [...new Set(pages)].slice(0, 5).forEach((page, i) => {
      const face = new Mesh(new PlaneGeometry(.2, .074), new MeshStandardMaterial({map: flagFace(page ? `p. ${page}` : ''), roughness: .7, side: DoubleSide}));
      const y = page ? doc.aspect / 2 - .12 - Math.min(1, page / Math.max(total, 8)) * doc.aspect * .7 - i * .02 : doc.aspect / 2 - .14 - i * .1;
      face.position.set(.5, y, .002 * i); face.castShadow = true; doc.flags.add(face);
    });
  }

  function place() {
    // The rail covers the left edge and an answer covers more of it; sheets use what is left.
    const rail = parseFloat(getComputedStyle(host).getPropertyValue('--rail')) || 0, W = (width - rail) / UNIT, H = height / UNIT, wide = width > 860, n = docs.length, cited = props.cited?.slice(0, 4), mid = rail / 2 / UNIT;
    const column = host.parentElement?.querySelector('.ask')?.getBoundingClientRect().right ?? 0;
    docs.forEach((doc, i) => {
      const aim = doc.aim, rank = cited?.findIndex(c => c.id === doc.id) ?? -1, lifted = hovered === doc.id || props.focus === doc.id;
      if (cited && rank >= 0) {
        const m = cited.length;
        if (wide) {
          const room = (width - column) / UNIT, cx = column / 2 / UNIT - .06, size = Math.min(room * [0, .7, .56, .46, .45][m], H * [0, .5, .33, .31, .31][m]);
          const spots = m === 1 ? [[0, 0]] : m === 2 ? [[-.24, .7], [.2, -.72]] : m === 3 ? [[-.55, .72], [.5, .3], [-.42, -.74]] : [[-.56, .78], [.54, .66], [-.52, -.68], [.56, -.8]];
          Object.assign(aim, {x: cx + spots[rank][0] * size, y: spots[rank][1] * size - .1, turn: [.05, -.045, .03, -.06][rank] * (m === 1 ? .4 : 1), size});
        } else {
          const size = Math.min(H * .56, W / (m + .4) * 1.15), step = Math.min(size * 1.06, (W - size - .5) / Math.max(1, m - 1));
          Object.assign(aim, {x: (rank - (m - 1) / 2) * step, y: -.05, turn: [.04, -.03, .035, -.04][rank], size});
        }
        Object.assign(aim, {z: .03 + rank * .06, curl: .8, flag: 1, tilt: 0});
        if (lifted) {aim.z = 1.7; aim.turn *= .2; aim.curl = .35; aim.tilt = -.05; aim.y *= .9; if (props.focus === doc.id && wide) aim.size *= 1.08;}
        return;
      }
      if (cited) {Object.assign(aim, {x: mid + (i - (n - 1) / 2) * 1.1 + (wide ? W * .28 : 0), y: -H / 2 - 4, z: .05, turn: 0, tilt: 0, flag: 0}); return;}
      const size = Math.max(1.75, Math.min(3.1, W * .235)), reach = Math.min(W * (wide ? .92 : 1.12) - size, size * .74 * (n - 1)), R = Math.max(W * 1.25, 7), angle = n > 1 ? (i / (n - 1) - .5) * (reach / R) : 0;
      const top = -H / 2 + (wide ? Math.min(4, H * .425) : H * .8);
      Object.assign(aim, {x: mid + Math.sin(angle) * R, y: top - size * .707 - R * (1 - Math.cos(angle)), z: .04 + i * .15, turn: -angle, size, curl: .3, flag: 0, tilt: 0});
      if (lifted) {aim.y += .62; aim.z += 1.5; aim.curl = .4; aim.tilt = -.06; aim.turn *= .5;}
    });
  }

  function draw() {
    for (const doc of docs) {
      const {x, y, z, tilt, turn, size, flag: out} = doc.now;
      const wave = props.busy && !props.still ? Math.max(0, Math.sin(clock * 4.2 - docs.indexOf(doc) * .75)) ** 2 : 0;
      doc.group.position.set(x, y + wave * .34, z + wave * .7); doc.group.rotation.set(tilt, 0, turn); doc.group.scale.setScalar(size);
      doc.flags.position.x = -.12 + .15 * out; doc.flags.visible = out > .02;
      curl(doc);
    }
    renderer.render(scene, camera);
  }

  function step(time: number) {
    frame = 0;
    const dt = Math.min(.032, (time - last) / 1000 || .016); last = time; clock += dt;
    let moving = props.busy;
    for (const doc of docs) for (const k of KEYS) {
      const gap = doc.aim[k] - doc.now[k];
      doc.speed[k] += (gap * 74 - doc.speed[k] * 15.5) * dt; doc.now[k] += doc.speed[k] * dt;
      if (Math.abs(gap) > .0008 || Math.abs(doc.speed[k]) > .003) moving = true; else {doc.now[k] = doc.aim[k]; doc.speed[k] = 0;}
    }
    draw();
    if (moving && !gone) frame = requestAnimationFrame(step);
  }
  function wake() {
    if (gone) return;
    place();
    if (props.still) {docs.forEach(d => {Object.assign(d.now, d.aim); KEYS.forEach(k => {d.speed[k] = 0;});}); if (!frame) frame = requestAnimationFrame(() => {frame = 0; draw();});}
    else if (!frame) {last = performance.now(); frame = requestAnimationFrame(step);}
  }

  function resize() {
    width = Math.max(1, host.clientWidth); height = Math.max(1, host.clientHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(width, height);
    const W = width / UNIT, H = height / UNIT, far = H / 2 / Math.tan(camera.fov * Math.PI / 360);
    camera.aspect = W / H; camera.position.set(0, -far * .1, far); camera.lookAt(0, 0, 0); camera.updateProjectionMatrix();
    desk.scale.set(W * 1.5, H * 1.6, 1); felt.repeat.set(W * 1.3, H * 1.3);
    const span = Math.max(W, H * 1.3);
    lamps.forEach((lamp, i) => {
      const turn = i / lamps.length * Math.PI * 2, wide = i ? .055 : 0;
      lamp.position.set(span * .74 + Math.cos(turn) * span * wide, span * .72 + Math.sin(turn) * span * wide, span * 1.15);
      lamp.target.position.set(-span * .03, -span * .06, 0); lamp.angle = .56;
      lamp.shadow.camera.near = span * .5; lamp.shadow.camera.far = span * 2.6; lamp.shadow.camera.updateProjectionMatrix();
    });
    wake();
  }

  function paint() {
    const style = getComputedStyle(host), night = style.getPropertyValue('--night').trim() === '1';
    marker = toHex(style.getPropertyValue('--marker'));
    desk.material.color = new Color(toHex(style.getPropertyValue('--desk')));
    sky.intensity = night ? .62 : 1.25; sky.color.set(night ? '#b9cbe6' : '#f3f8ff'); sky.groundColor.set(night ? '#a5b4cb' : '#e9eef2');
    for (const lamp of lamps) {lamp.intensity = (night ? 2.9 : 2.6) / lamps.length; lamp.color.set(night ? '#fff3e4' : '#fffaf2'); lamp.penumbra = 1; lamp.angle = night ? .44 : .6;}
  }

  const pick = (event: PointerEvent | MouseEvent) => {
    const box = host.getBoundingClientRect();
    pointer.set((event.clientX - box.left) / width * 2 - 1, 1 - (event.clientY - box.top) / height * 2);
    hand.setFromCamera(pointer, camera);
    const hit = hand.intersectObjects(docs.map(d => d.sheet), false)[0];
    return docs.find(d => d.sheet === hit?.object)?.id ?? null;
  };
  const over = (event: PointerEvent) => {if (event.pointerType !== 'mouse') return; const id = pick(event); if (id !== hovered) {hovered = id; host.style.cursor = id ? 'pointer' : ''; wake();}};
  const leave = () => {if (hovered) {hovered = null; host.style.cursor = ''; wake();}};
  const click = (event: MouseEvent) => {const id = pick(event); if (id) props.open(id);};
  host.addEventListener('pointermove', over); host.addEventListener('pointerleave', leave); host.addEventListener('click', click);
  const watcher = new ResizeObserver(resize); watcher.observe(host);

  function drop(doc: Doc) {scene.remove(doc.group); doc.group.traverse(part => {if (part instanceof Mesh && part.geometry) part.geometry.dispose();}); doc.sheet.material.map?.dispose(); doc.sheet.material.dispose();}
  function update(next: Props) {
    const before = props; props = next;
    if (next.look !== before.look || !docs.length) {paint(); flagTextures.forEach(t => t.dispose()); flagTextures.clear();}
    // The desk holds seven sheets; cited sources always get a place.
    const wanted = next.sources.filter(s => next.cited?.some(c => c.id === s.id)).concat(next.sources.filter(s => !next.cited?.some(c => c.id === s.id))).slice(0, 7);
    const ordered = next.sources.filter(s => wanted.includes(s));
    docs.filter(d => !ordered.some(s => d.key === `${s.id}/${!!s.original_saved}`)).forEach(drop);
    docs = ordered.map((s, i) => docs.find(d => d.key === `${s.id}/${!!s.original_saved}`) ?? build(s, i + 1));
    if (next.cited && (next.cited !== before.cited || next.look !== before.look)) for (const c of next.cited) {
      const doc = docs.find(d => d.id === c.id), source = next.sources.find(s => s.id === c.id);
      if (doc && source) void cover(source).then(face => {if (!gone && props.cited === next.cited) {flag(doc, c.pages, face.pages); wake();}});
    }
    wake();
  }
  resize(); update(first);
  return {update, dispose() {
    gone = true; cancelAnimationFrame(frame); watcher.disconnect();
    host.removeEventListener('pointermove', over); host.removeEventListener('pointerleave', leave); host.removeEventListener('click', click);
    docs.forEach(drop); flagTextures.forEach(t => t.dispose()); [fibre, felt, plain, steel, desk.material, desk.geometry, edge].forEach(x => x.dispose());
    lamps.forEach(l => l.dispose()); renderer.dispose(); renderer.domElement.remove();
  }};
}

// Theme colours are written in oklch; three.js needs them as sRGB.
function toHex(color: string) {
  const c = document.createElement('canvas').getContext('2d', {willReadFrequently: true})!;
  c.fillStyle = color; c.fillRect(0, 0, 1, 1);
  return '#' + [...c.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join('');
}

export default function Desk(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<ReturnType<typeof createDesk> | null>(null);
  const latest = useRef(props); latest.current = props;
  useEffect(() => {
    // Without WebGL the workspace still works; it simply has no desk behind it.
    try {scene.current = createDesk(host.current!, latest.current);} catch {scene.current = null;}
    return () => {scene.current?.dispose(); scene.current = null;};
  }, []);
  useEffect(() => {scene.current?.update(latest.current);}, [props.sources, props.cited, props.busy, props.focus, props.still, props.look]);
  return <div ref={host} className="desk" aria-hidden="true"/>;
}
