import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import gsap from 'gsap';
import { Stage } from '../../scenes/Stage';
import type { SceneProps } from '../../scenes/WorldView';
import { SPECIAL } from '../../content';
import { HallTabs } from './HallTabs';
import { PREFIX, useSave } from '../../lib/store';
import { useFocusRequest, useUI } from '../../lib/ui';
import { egg, reveal } from '../../lib/actions';
import { Particles, glowTexture, useScreenPick } from '../common3d';
import { Env } from '../fx';
import { lathe } from '../geo';
import { marble, wallpaper } from '../textures';
import { COLS, EXHIBITS, KIND_SIZE, ROWS, type Exhibit } from './layout';

const APO = 9; // расстояние от центра до стены
const WALL_W = 2 * APO * Math.tan(Math.PI / 6);
const WALL_H = 7.2;
const BASE = import.meta.env.BASE_URL;

/** Угол стены зала h (камера смотрит на -Z при угле 0). */
const hallAngle = (h: number) => (h * Math.PI) / 3;

function exhibitTransform(ex: Exhibit, out: THREE.Object3D) {
  const a = hallAngle(ex.hall);
  const x = (ex.col - (COLS - 1) / 2) * 1.9;
  const y = 1.45 + (ROWS - 1 - ex.row) * 1.12;
  // точка на стене в локальных координатах зала: стена на z = -APO
  const local = new THREE.Vector3(x, y, -APO + 0.06);
  local.applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
  out.position.copy(local);
  out.rotation.set(0, a, 0);
  const [w, h] = KIND_SIZE[ex.kind];
  out.scale.set(w * 0.78, h * 0.78, 1);
  out.updateMatrix();
}

/* ───── процедурная «картина» в шейдере + бархатная шторка, которая поднимается при открытии ───── */
const paintingVert = /* glsl */ `
  attribute float aHue; attribute float aOpen; attribute float aKind;
  varying vec2 vUv; varying float vHue; varying float vOpen; varying float vKind;
  void main(){ vUv = uv; vHue = aHue; vOpen = aOpen; vKind = aKind;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.0); }`;
const paintingFrag = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv; varying float vHue; varying float vOpen; varying float vKind;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
  float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ return n(p)*0.5 + n(p*2.1)*0.25 + n(p*4.3)*0.125 + n(p*8.7)*0.0625; }
  vec3 pal(float t){ return 0.55 + 0.45*cos(6.2831*(vec3(0.95,0.75,0.85)*t + vec3(0.0,0.15,0.3))); }
  vec3 landscape(vec2 uv, float hue, bool night){
    vec3 sky = mix(pal(hue + 0.1), pal(hue + 0.45), smoothstep(0.2, 1.0, uv.y));
    if (night) sky = mix(vec3(0.08,0.06,0.2), pal(hue+0.5)*0.6, smoothstep(1.0, 0.3, uv.y));
    vec3 col = sky;
    col += (fbm(uv*vec2(3.0, 6.0) + hue*10.0) - 0.5) * 0.18;
    if (night) col += step(0.985, h(floor(uv*80.0))) * 0.9;
    vec2 sp = vec2(0.25 + hue*0.5, 0.7);
    float sun = smoothstep(0.11, 0.09, distance(uv, sp));
    float halo = smoothstep(0.4, 0.0, distance(uv, sp));
    col += halo * vec3(1.0, 0.85, 0.7) * 0.25;
    col = mix(col, night ? vec3(0.95,0.95,1.0) : vec3(1.0, 0.92, 0.78), sun);
    float m1 = 0.42 + 0.1*sin(uv.x*5.0 + hue*20.0) + fbm(uv*vec2(4.0,1.0)+hue*7.0)*0.12;
    float m2 = 0.3 + 0.07*sin(uv.x*8.0 + hue*13.0) + fbm(uv*vec2(6.0,1.0)+hue*3.0)*0.08;
    col = mix(col, mix(pal(hue+0.7), sky, 0.45) * 0.75, smoothstep(0.004, 0.0, uv.y - m1));
    col = mix(col, pal(hue+0.9) * 0.5, smoothstep(0.004, 0.0, uv.y - m2));
    // вода с отражением светила
    if (uv.y < 0.18) {
      vec3 water = mix(pal(hue+0.45)*0.5, sky*0.6, 0.5);
      water += smoothstep(0.03, 0.0, abs(uv.x - sp.x)) * (0.5 + 0.5*sin(uv.y*120.0 + uTime)) * 0.4;
      col = water;
    }
    return col;
  }
  void main(){
    vec2 uv = vUv;
    vec3 col;
    if (vKind > 1.5 && vKind < 2.5) {
      // письмо под стеклом: бумага, строчки, сургуч
      col = vec3(0.98, 0.94, 0.86) - fbm(uv*12.0)*0.06;
      float lines = step(0.9, fract(uv.y*10.0)) * step(0.14, uv.x) * step(uv.x, 0.86) * step(0.25, uv.y) * step(uv.y, 0.85);
      lines *= 0.6 + 0.4*n(vec2(uv.x*40.0, floor(uv.y*10.0)));
      col -= lines * 0.32 * vec3(0.6, 0.55, 0.7);
      float seal = smoothstep(0.1, 0.09, distance(uv * vec2(1.0, 1.25), vec2(0.5, 0.18)));
      col = mix(col, vec3(0.6, 0.22, 0.32), seal);
    } else if (vKind > 2.5 && vKind < 3.5) {
      // медальон: розетка-витраж
      vec2 c = uv - 0.5; float r = length(c) * 2.0; float a = atan(c.y, c.x);
      float petals = abs(cos(a * 6.0)) * 0.5 + 0.5;
      col = mix(pal(vHue + 0.2), pal(vHue + 0.6), smoothstep(petals - 0.1, petals, r));
      col = mix(col, vec3(1.0, 0.85, 0.55), smoothstep(0.02, 0.0, abs(r - 0.55)));
      col = mix(col, vec3(1.0, 0.95, 0.85), smoothstep(0.15, 0.1, r));
      col += (fbm(uv * 8.0) - 0.5) * 0.1;
    } else {
      col = landscape(uv, vHue, vKind > 0.5 && vKind < 1.5 ? true : fract(vHue * 7.0) > 0.5);
    }
    // мазки и лак
    col *= 0.92 + fbm(uv * 30.0) * 0.12;
    col *= 0.85 + 0.15 * smoothstep(0.7, 0.2, length(uv - 0.5));
    // бархатная шторка: опускается сверху, поднимается при открытии
    float edge = vOpen * 1.08 + sin(uv.x * 25.0) * 0.012;
    if (uv.y > edge - 0.0001 || vOpen < 0.001) {
      float folds = 0.55 + 0.45 * pow(abs(sin(uv.x * 18.0 + sin(uv.y * 3.0 + uTime * 0.3) * 0.4)), 0.7);
      vec3 velvet = mix(vec3(0.22, 0.06, 0.16), vec3(0.55, 0.18, 0.36), folds);
      velvet *= 0.8 + 0.2 * uv.y;
      float fringe = smoothstep(0.05, 0.0, uv.y - edge) * step(0.5, fract(uv.x * 40.0));
      velvet = mix(velvet, vec3(0.95, 0.78, 0.45), fringe);
      float tassel = smoothstep(0.035, 0.0, uv.y - edge);
      velvet = mix(velvet, vec3(0.85, 0.65, 0.35), tassel * 0.6);
      col = velvet;
    }
    gl_FragColor = vec4(col, 1.0);
  }`;

const KIND_INDEX = ['painting', 'portrait', 'letter', 'medallion', 'wide'] as const;
const S_EX = 0.78;

/** Объёмная рама: профиль со скосом + угловые розетки. Строится один раз под каждый тип. */
function buildFrame(kind: (typeof KIND_INDEX)[number]) {
  const [w0, h0] = KIND_SIZE[kind];
  const w = w0 * S_EX, h = h0 * S_EX;
  const parts: THREE.BufferGeometry[] = [];
  if (kind === 'medallion') {
    const t1 = new THREE.TorusGeometry(w / 2 + 0.05, 0.06, 10, 48);
    const t2 = new THREE.TorusGeometry(w / 2 + 0.13, 0.03, 8, 48);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      parts.push(new THREE.SphereGeometry(0.035, 8, 6).translate(Math.cos(a) * (w / 2 + 0.13), Math.sin(a) * (w / 2 + 0.13), 0.03));
    }
    parts.push(t1, t2);
  } else {
    const b = kind === 'letter' ? 0.06 : 0.11;
    const outer = new THREE.Shape();
    outer.moveTo(-w / 2 - b, -h / 2 - b);
    outer.lineTo(w / 2 + b, -h / 2 - b);
    outer.lineTo(w / 2 + b, h / 2 + b);
    outer.lineTo(-w / 2 - b, h / 2 + b);
    const hole = new THREE.Path();
    hole.moveTo(-w / 2, -h / 2);
    hole.lineTo(-w / 2, h / 2);
    hole.lineTo(w / 2, h / 2);
    hole.lineTo(w / 2, -h / 2);
    outer.holes.push(hole);
    parts.push(new THREE.ExtrudeGeometry(outer, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 2 }));
    if (kind !== 'letter') {
      // внутренний тонкий валик
      const lip = new THREE.Shape();
      lip.moveTo(-w / 2 - 0.02, -h / 2 - 0.02);
      lip.lineTo(w / 2 + 0.02, -h / 2 - 0.02);
      lip.lineTo(w / 2 + 0.02, h / 2 + 0.02);
      lip.lineTo(-w / 2 - 0.02, h / 2 + 0.02);
      lip.holes.push(hole);
      parts.push(new THREE.ExtrudeGeometry(lip, { depth: 0.07, bevelEnabled: false }));
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]])
        parts.push(new THREE.SphereGeometry(0.06, 10, 8).scale(1, 1, 0.6).translate(x * (w / 2 + b * 0.5), y * (h / 2 + b * 0.5), 0.08));
      // гребень сверху
      parts.push(new THREE.SphereGeometry(0.09, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.6, 1, 0.5).translate(0, h / 2 + b, 0.04));
    }
  }
  const g = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)).map((p) => { p.deleteAttribute('uv'); return p; }))!;
  parts.forEach((p) => p.dispose());
  g.computeVertexNormals();
  return g;
}

let poolTex: THREE.Texture | null = null;
function lightPool() {
  if (poolTex) return poolTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(64, 10, 2, 64, 50, 80);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)');
  gr.addColorStop(0.5, 'rgba(255,255,255,0.3)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  poolTex = new THREE.CanvasTexture(c);
  return poolTex;
}

function Exhibits({ openedSet, hot }: { openedSet: Set<string>; hot: React.MutableRefObject<number | null> }) {
  const n = EXHIBITS.length;
  const frameGeos = useMemo(() => KIND_INDEX.map(buildFrame), []);
  const planeGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, 1);
    g.setAttribute('aHue', new THREE.InstancedBufferAttribute(new Float32Array(EXHIBITS.map((e) => e.hue)), 1));
    g.setAttribute('aOpen', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
    g.setAttribute('aKind', new THREE.InstancedBufferAttribute(new Float32Array(EXHIBITS.map((e) => KIND_INDEX.indexOf(e.kind))), 1));
    return g;
  }, [n]);
  const mat = useMemo(() => new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 } }, vertexShader: paintingVert, fragmentShader: paintingFrag }), []);
  const lampGeo = useMemo(() => {
    const arm = new THREE.CylinderGeometry(0.012, 0.012, 0.18, 6).rotateX(Math.PI / 2).translate(0, 0, 0.09);
    const shade = new THREE.CylinderGeometry(0.03, 0.05, 0.36, 12, 1, true).rotateZ(Math.PI / 2).translate(0, -0.02, 0.18);
    const g = mergeGeometries([arm.toNonIndexed(), shade.toNonIndexed()])!;
    return g;
  }, []);
  useEffect(() => () => { frameGeos.forEach((g) => g.dispose()); planeGeo.dispose(); mat.dispose(); lampGeo.dispose(); }, [frameGeos, planeGeo, mat, lampGeo]);
  const frameRefs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const planes = useRef<THREE.InstancedMesh>(null);
  const lamps = useRef<THREE.InstancedMesh>(null);
  const pools = useRef<THREE.InstancedMesh>(null);
  const targets = useRef(new Float32Array(n));
  const counts = useMemo(() => KIND_INDEX.map((k) => EXHIBITS.filter((e) => e.kind === k).length), []);
  useEffect(() => {
    EXHIBITS.forEach((e, i) => (targets.current[i] = openedSet.has(e.entry.id) ? 1 : 0));
    const c = new THREE.Color();
    EXHIBITS.forEach((e, i) => pools.current!.setColorAt(i, c.set(openedSet.has(e.entry.id) ? '#ffcf8a' : '#3a2e4a')));
    if (pools.current!.instanceColor) pools.current!.instanceColor.needsUpdate = true;
  }, [openedSet]);
  useEffect(() => {
    const o = new THREE.Object3D();
    const ctr = [0, 0, 0, 0, 0];
    const up = new THREE.Vector3(0, 1, 0);
    EXHIBITS.forEach((ex, i) => {
      exhibitTransform(ex, o);
      planes.current!.setMatrixAt(i, o.matrix);
      const k = KIND_INDEX.indexOf(ex.kind);
      const fo = new THREE.Object3D();
      fo.position.copy(o.position);
      fo.rotation.copy(o.rotation);
      fo.updateMatrix();
      frameRefs.current[k]!.setMatrixAt(ctr[k]++, fo.matrix);
      // лампа над рамой
      const [, hh] = KIND_SIZE[ex.kind];
      const lo = new THREE.Object3D();
      lo.position.copy(o.position).addScaledVector(up, (hh * S_EX) / 2 + 0.2);
      lo.rotation.copy(o.rotation);
      lo.updateMatrix();
      lamps.current!.setMatrixAt(i, lo.matrix);
      // пятно света на стене
      const po = new THREE.Object3D();
      po.position.copy(o.position).addScaledVector(up, 0.12);
      po.position.add(new THREE.Vector3(0, 0, -0.04).applyAxisAngle(up, hallAngle(ex.hall)));
      po.rotation.copy(o.rotation);
      po.scale.set(1.25, 1.15, 1);
      po.updateMatrix();
      pools.current!.setMatrixAt(i, po.matrix);
    });
    planes.current!.instanceMatrix.needsUpdate = true;
    lamps.current!.instanceMatrix.needsUpdate = true;
    pools.current!.instanceMatrix.needsUpdate = true;
    frameRefs.current.forEach((f) => f && (f.instanceMatrix.needsUpdate = true));
  }, []);
  useFrame((_, dt) => {
    mat.uniforms.uTime.value += dt;
    const a = planeGeo.attributes.aOpen as THREE.InstancedBufferAttribute;
    const arr = a.array as Float32Array;
    let dirty = false;
    for (let i = 0; i < n; i++) {
      const t = targets.current[i];
      if (Math.abs(arr[i] - t) > 0.002) {
        arr[i] += (t - arr[i]) * Math.min(1, dt * 1.2);
        dirty = true;
      }
    }
    if (dirty) a.needsUpdate = true;
    void hot;
  });
  return (
    <group>
      <instancedMesh ref={pools} args={[undefined, undefined, n]} frustumCulled={false} renderOrder={1}>
        <planeGeometry />
        <meshBasicMaterial map={lightPool()} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.38} />
      </instancedMesh>
      <instancedMesh ref={planes} args={[planeGeo, mat, n]} frustumCulled={false} />
      {KIND_INDEX.map((k, i) => (
        <instancedMesh key={k} ref={(el) => (frameRefs.current[i] = el)} args={[frameGeos[i], undefined, counts[i]]} frustumCulled={false}>
          <meshStandardMaterial color={k === 'letter' ? '#6b4430' : k === 'medallion' ? '#e8d2a8' : '#EBCB91'} metalness={k === 'letter' ? 0.1 : 0.95} roughness={k === 'letter' ? 0.6 : 0.28} />
        </instancedMesh>
      ))}
      <instancedMesh ref={lamps} args={[lampGeo, undefined, n]} frustumCulled={false}>
        <meshStandardMaterial color="#c9a46a" metalness={0.9} roughness={0.3} emissive="#ffcf8a" emissiveIntensity={0.25} />
      </instancedMesh>
    </group>
  );
}

/** Фотографии из JSON (optionalImage) — загружаются, только если экспонат открыт. */
function Photo({ ex }: { ex: Exhibit }) {
  const tex = useLoader(THREE.TextureLoader, `${BASE}${ex.entry.optionalImage!.replace(/^\//, '')}`);
  const o = useMemo(() => {
    const ob = new THREE.Object3D();
    exhibitTransform(ex, ob);
    ob.position.add(new THREE.Vector3(0, 0, 0.012).applyAxisAngle(new THREE.Vector3(0, 1, 0), hallAngle(ex.hall)));
    return ob;
  }, [ex]);
  tex.colorSpace = THREE.SRGBColorSpace;
  return (
    <mesh position={o.position} rotation={o.rotation} scale={o.scale}>
      <planeGeometry />
      <meshBasicMaterial map={tex} toneMapped={false} />
    </mesh>
  );
}

const WALL_TINT = ['#5c4f86', '#7a5070', '#4f5c86', '#6b4c6e', '#56508a', '#6a5a7e'];

function coffers() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#3a2f5c';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#2a2148';
  g.fillRect(10, 10, 108, 108);
  g.strokeStyle = '#d9b77a';
  g.lineWidth = 3;
  g.strokeRect(10, 10, 108, 108);
  g.fillStyle = '#d9b77a';
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.ellipse(64 + Math.cos(a) * 12, 64 + Math.sin(a) * 12, 9, 4, a, 0, 7);
  }
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(40, 8);
  return t;
}

function Room({ quality }: { quality: SceneProps['quality'] }) {
  const walls = useMemo(() => Array.from({ length: 6 }, (_, h) => h), []);
  const mb = marble('#efe7f0', '#a996b8');
  const mb2 = marble('#5a4a72', '#d9c3e8');
  const wp = wallpaper('#4a3a72', '#5d4b8c');
  const cof = useMemo(coffers, []);
  useMemo(() => wp.repeat.set(7, 5), [wp]);
  const shaft = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { uTime: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
        fragmentShader: 'uniform float uTime; varying vec2 vUv; void main(){ float a = smoothstep(0.0, 0.6, vUv.y) * (0.55 + 0.45*sin(vUv.x*40.0 + uTime*0.5)) * 0.07; gl_FragColor = vec4(vec3(1.0,0.9,0.75)*a, a);} ',
      }),
    [],
  );
  useFrame((_, dt) => (shaft.uniforms.uTime.value += dt));
  useEffect(() => () => { cof.dispose(); shaft.dispose(); }, [cof, shaft]);
  const columnGeo = useMemo(() => lathe([[0, 0], [0.42, 0], [0.42, 0.18], [0.34, 0.26], [0.3, 0.32], [0.27, 0.4], [0.25, WALL_H - 0.8], [0.3, WALL_H - 0.7], [0.38, WALL_H - 0.55], [0.4, WALL_H - 0.45], [0, WALL_H - 0.45]], 20), []);
  const panelGeo = useMemo(() => new THREE.BoxGeometry(1.3, 0.55, 0.06), []);
  const dentilGeo = useMemo(() => new THREE.BoxGeometry(0.08, 0.1, 0.1), []);
  const pRef = useRef<THREE.InstancedMesh>(null);
  const dRef = useRef<THREE.InstancedMesh>(null);
  const nPanel = 6 * 7, nDent = 6 * 48;
  useEffect(() => {
    const o = new THREE.Object3D();
    let pi = 0, di = 0;
    const up = new THREE.Vector3(0, 1, 0);
    for (let h = 0; h < 6; h++) {
      const a = hallAngle(h);
      for (let k = 0; k < 7; k++) {
        o.position.set((k - 3) * 1.42, 0.5, -APO + 0.06).applyAxisAngle(up, a);
        o.rotation.set(0, a, 0);
        o.updateMatrix();
        pRef.current!.setMatrixAt(pi++, o.matrix);
      }
      for (let k = 0; k < 48; k++) {
        o.position.set(-WALL_W / 2 + 0.1 + k * (WALL_W - 0.2) / 47, WALL_H - 0.5, -APO + 0.12).applyAxisAngle(up, a);
        o.rotation.set(0, a, 0);
        o.updateMatrix();
        dRef.current!.setMatrixAt(di++, o.matrix);
      }
    }
    pRef.current!.instanceMatrix.needsUpdate = true;
    dRef.current!.instanceMatrix.needsUpdate = true;
  }, []);
  useEffect(() => () => { columnGeo.dispose(); panelGeo.dispose(); dentilGeo.dispose(); }, [columnGeo, panelGeo, dentilGeo]);
  return (
    <group>
      {/* пол: мрамор + инкрустация */}
      <mesh rotation={[-Math.PI / 2, 0, Math.PI / 6]}>
        <circleGeometry args={[APO * 1.16, 6]} />
        <meshStandardMaterial color="#9d90b2" map={mb.map} normalMap={mb.normalMap} roughness={0.3} metalness={0.05} />
      </mesh>
      {[[5.2, 5.5], [3.0, 3.2]].map(([r0, r1], i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, Math.PI / 6]} position={[0, 0.006, 0]}>
          <ringGeometry args={[r0, r1, 6]} />
          <meshStandardMaterial color="#EBCB91" metalness={0.9} roughness={0.25} />
        </mesh>
      ))}
      <mesh rotation={[-Math.PI / 2, 0, Math.PI / 6]} position={[0, 0.004, 0]}>
        <ringGeometry args={[3.2, 5.2, 6]} />
        <meshStandardMaterial color="#8a78a8" map={mb2.map} roughness={0.2} />
      </mesh>
      {/* купол с кессонами и окулусом */}
      <mesh position={[0, WALL_H, 0]}>
        <sphereGeometry args={[APO * 1.08, 48, 16, 0, Math.PI * 2, 0.16, Math.PI / 2 - 0.16]} />
        <meshStandardMaterial map={cof} side={THREE.BackSide} roughness={0.8} emissive="#2a2148" emissiveIntensity={0.3} />
      </mesh>
      <mesh position={[0, WALL_H + APO * 1.07, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[APO * 1.08 * Math.sin(0.16), 0.12, 8, 48]} />
        <meshStandardMaterial color="#EBCB91" metalness={0.9} roughness={0.25} />
      </mesh>
      <mesh position={[0, WALL_H + APO * 1.1, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <circleGeometry args={[APO * 1.08 * Math.sin(0.16), 32]} />
        <meshBasicMaterial color="#cfd6ff" toneMapped={false} />
      </mesh>
      <mesh position={[0, (WALL_H + APO) / 2 + 0.6, 0]} material={shaft}>
        <cylinderGeometry args={[1.45, 2.4, WALL_H + APO * 1.05, 32, 1, true]} />
      </mesh>
      {walls.map((h) => {
        const a = hallAngle(h);
        return (
          <group key={h} rotation={[0, a, 0]}>
            <mesh position={[0, WALL_H / 2, -APO]}>
              <planeGeometry args={[WALL_W, WALL_H]} />
              <meshStandardMaterial color={WALL_TINT[h]} map={wp} roughness={0.9} />
            </mesh>
            <mesh position={[0, 0.5, -APO + 0.02]}>
              <planeGeometry args={[WALL_W, 1.0]} />
              <meshStandardMaterial color="#3b2a48" roughness={0.6} />
            </mesh>
            <mesh position={[0, 1.02, -APO + 0.08]}>
              <boxGeometry args={[WALL_W, 0.06, 0.12]} />
              <meshStandardMaterial color="#EBCB91" metalness={0.9} roughness={0.3} />
            </mesh>
            <mesh position={[0, 0.06, -APO + 0.08]}>
              <boxGeometry args={[WALL_W, 0.12, 0.14]} />
              <meshStandardMaterial color="#2a1d34" roughness={0.5} />
            </mesh>
            <mesh position={[0, WALL_H - 0.3, -APO + 0.12]}>
              <boxGeometry args={[WALL_W, 0.22, 0.24]} />
              <meshStandardMaterial color="#efe6f0" map={mb.map} roughness={0.5} />
            </mesh>
            <mesh position={[0, WALL_H - 0.12, -APO + 0.2]}>
              <boxGeometry args={[WALL_W, 0.12, 0.36]} />
              <meshStandardMaterial color="#EBCB91" metalness={0.85} roughness={0.3} />
            </mesh>
            <mesh geometry={columnGeo} position={[WALL_W / 2, 0, -APO + 0.05]}>
              <meshStandardMaterial color="#f3ecf6" map={mb.map} roughness={0.35} />
            </mesh>
          </group>
        );
      })}
      <instancedMesh ref={pRef} args={[panelGeo, undefined, nPanel]}>
        <meshStandardMaterial color="#4a3458" roughness={0.5} />
      </instancedMesh>
      <instancedMesh ref={dRef} args={[dentilGeo, undefined, nDent]}>
        <meshStandardMaterial color="#efe6f0" roughness={0.5} />
      </instancedMesh>
      <Centerpiece quality={quality} />
    </group>
  );
}

/** Сердце музея: постамент, стеклянный колпак со звездой, бархатные канаты. */
function Centerpiece({ quality }: { quality: SceneProps['quality'] }) {
  const mb = marble('#efe7f0', '#a996b8');
  const star = useRef<THREE.Group>(null);
  useFrame(({ clock }, dt) => {
    star.current!.rotation.y += dt * 0.5;
    star.current!.position.y = 1.75 + Math.sin(clock.elapsedTime) * 0.06;
  });
  const pedestal = useMemo(() => lathe([[0, 0], [0.62, 0], [0.62, 0.12], [0.5, 0.2], [0.42, 0.3], [0.36, 1.0], [0.46, 1.1], [0.52, 1.2], [0.52, 1.28], [0, 1.28]], 24), []);
  const post = useMemo(() => lathe([[0, 0], [0.14, 0], [0.12, 0.05], [0.035, 0.12], [0.03, 0.85], [0.06, 0.9], [0.05, 0.98], [0, 1.0]], 12), []);
  const ropes = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const n = 6, r = 2.0;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2 + 0.5, a1 = ((i + 1) / n) * Math.PI * 2 + 0.5;
      if (i === 0) continue; // проход
      const A = new THREE.Vector3(Math.cos(a0) * r, 0.88, Math.sin(a0) * r), B = new THREE.Vector3(Math.cos(a1) * r, 0.88, Math.sin(a1) * r);
      const M = A.clone().lerp(B, 0.5).setY(0.62);
      parts.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(A, M, B), 16, 0.03, 6, false));
    }
    return mergeGeometries(parts)!;
  }, []);
  useEffect(() => () => { pedestal.dispose(); post.dispose(); ropes.dispose(); }, [pedestal, post, ropes]);
  return (
    <group>
      <mesh geometry={pedestal}>
        <meshStandardMaterial color="#f3ecf6" map={mb.map} roughness={0.25} />
      </mesh>
      <mesh position={[0, 1.29, 0]}>
        <cylinderGeometry args={[0.44, 0.46, 0.04, 32]} />
        <meshStandardMaterial color="#EBCB91" metalness={0.9} roughness={0.25} />
      </mesh>
      <mesh position={[0, 1.31, 0]}>
        <sphereGeometry args={[0.42, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#e8f0ff" transparent opacity={0.18} roughness={0.02} metalness={0.3} envMapIntensity={2} depthWrite={false} />
      </mesh>
      <group ref={star} position={[0, 1.75, 0]}>
        <mesh scale={[0.11, 0.2, 0.11]}>
          <octahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color="#fff1d6" emissive="#ffcf8a" emissiveIntensity={3} flatShading />
        </mesh>
        <sprite scale={[1.4, 1.4, 1]}>
          <spriteMaterial map={glowTexture()} color="#ffd9a0" transparent opacity={0.7} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
        <pointLight color="#ffd9a0" intensity={quality === 'high' ? 6 : 4} distance={6} decay={1.6} />
      </group>
      {Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2 + 0.5;
        return (
          <mesh key={i} geometry={post} position={[Math.cos(a) * 2.0, 0, Math.sin(a) * 2.0]}>
            <meshStandardMaterial color="#d9b77a" metalness={0.95} roughness={0.25} />
          </mesh>
        );
      })}
      <mesh geometry={ropes}>
        <meshStandardMaterial color="#8a1f3e" roughness={0.6} />
      </mesh>
    </group>
  );
}

/** Пустая рамка-пасхалка над «Особенными днями». */
const EGG_POS = (() => {
  const p = new THREE.Vector3(0, 6.55, -APO + 0.08).applyAxisAngle(new THREE.Vector3(0, 1, 0), hallAngle(5));
  return p;
})();

function Rig({ hall, setHall, reduced, hot }: { hall: number; setHall: (h: number) => void; reduced: boolean; hot: React.MutableRefObject<number | null> }) {
  const { camera, size, gl } = useThree();
  const cam = camera as THREE.PerspectiveCamera;
  const aspect = size.width / size.height;
  const back = aspect < 0.8 ? 3.6 : aspect < 1.2 ? 2.8 : 1.0; // камера отходит назад на узких экранах
  const baseFov = aspect < 0.8 ? 82 : aspect < 1.2 ? 64 : 56;
  const view = useRef({ yaw: hallAngle(hall), zoom: 0, zx: 0, zy: 0 });
  const { reading } = useUI();
  const zoomed = useRef(false);
  const drag = useRef({ on: false, x: 0, start: 0 });
  const hallRef = useRef(hall);
  hallRef.current = hall;

  useEffect(() => {
    cam.fov = baseFov;
    cam.updateProjectionMatrix();
  }, [cam, baseFov]);

  // переход между залами
  useEffect(() => {
    const target = hallAngle(hall);
    let d = target - view.current.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    gsap.to(view.current, { yaw: view.current.yaw + d, duration: reduced ? 0.01 : 1.1, ease: 'power2.inOut' });
  }, [hall, reduced]);

  useEffect(() => {
    if (!reading && zoomed.current) {
      zoomed.current = false;
      gsap.to(view.current, { zoom: 0, duration: reduced ? 0.01 : 1.1, ease: 'power2.inOut' });
    }
  }, [reading, reduced]);

  // свайп для смены зала
  useEffect(() => {
    const el = gl.domElement;
    const down = (e: PointerEvent) => Object.assign(drag.current, { on: true, x: e.clientX, start: e.clientX });
    const up = (e: PointerEvent) => {
      if (!drag.current.on) return;
      drag.current.on = false;
      const dx = e.clientX - drag.current.start;
      if (Math.abs(dx) > 60) setHall((hallRef.current + (dx < 0 ? 1 : 5)) % 6);
    };
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    return () => {
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
    };
  }, [gl, setHall]);

  const open = (i: number) => {
    const ex = EXHIBITS[i];
    if (ex.hall !== hallRef.current) setHall(ex.hall);
    zoomed.current = true;
    const x = (ex.col - (COLS - 1) / 2) * 1.9;
    const y = 1.45 + (ROWS - 1 - ex.row) * 1.12;
    gsap.to(view.current, { zoom: 1, zx: x, zy: y, duration: reduced ? 0.01 : 1.2, ease: 'power2.inOut' });
    reveal(ex.entry.id, reduced ? 0 : 1000);
  };

  useFocusRequest(PREFIX.museum, (id) => {
    const i = EXHIBITS.findIndex((e) => e.entry.id === id);
    if (i >= 0) open(i);
  });

  useScreenPick({
    count: EXHIBITS.length + 1,
    radius: aspect < 0.8 ? 34 : 46,
    getWorldPos: (i, o) => {
      if (i === EXHIBITS.length) {
        o.copy(EGG_POS);
        return hallRef.current === 5;
      }
      const ex = EXHIBITS[i];
      if (ex.hall !== hallRef.current) return false;
      const t = new THREE.Object3D();
      exhibitTransform(ex, t);
      o.copy(t.position);
      return true;
    },
    onPick: (i) => (i === EXHIBITS.length ? egg('frame', SPECIAL.eggs.frame) : open(i)),
    onHover: (i) => (hot.current = i),
  });

  const fwd = useMemo(() => new THREE.Vector3(), []);
  const pos = useMemo(() => new THREE.Vector3(), []);
  const look = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }) => {
    const v = view.current;
    fwd.set(-Math.sin(v.yaw), 0, -Math.cos(v.yaw));
    const breathe = Math.sin(clock.elapsedTime * 0.4) * 0.05;
    // обзор: камера стоит позади центра и смотрит на стену
    pos.copy(fwd).multiplyScalar(-back).setY(3.4 + breathe);
    look.copy(fwd).multiplyScalar(APO).setY(3.6);
    if (v.zoom > 0) {
      const side = new THREE.Vector3(Math.cos(v.yaw), 0, -Math.sin(v.yaw));
      const tgt = fwd.clone().multiplyScalar(APO).add(side.clone().multiplyScalar(v.zx)).setY(v.zy);
      const near = fwd.clone().multiplyScalar(APO - 3.2).add(side.multiplyScalar(v.zx)).setY(v.zy);
      pos.lerp(near, v.zoom);
      look.lerp(tgt, v.zoom);
    }
    camera.position.copy(pos);
    camera.lookAt(look);
  });
  return null;
}

export default function Museum3D({ quality, reduced }: SceneProps) {
  const data = useSave();
  const [hall, setHall] = useState(0);
  const hot = useRef<number | null>(null);
  const openedSet = useMemo(() => new Set(data.opened.filter((id) => id.startsWith(PREFIX.museum))), [data.opened]);
  const photos = EXHIBITS.filter((e) => e.entry.optionalImage && openedSet.has(e.entry.id));
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setHall((h) => (h + 1) % 6);
      if (e.key === 'ArrowLeft') setHall((h) => (h + 5) % 6);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  const hallOpened = EXHIBITS.filter((e) => e.hall === hall && openedSet.has(e.entry.id)).length;
  return (
    <div className="flat" data-testid="museum-3d">
      <Stage quality={quality} label="Музей воспоминаний" camera={{ fov: 56, position: [0, 3.4, 0] }} background="#1a1530" bloom={{ strength: 0.5, radius: 0.5, threshold: 0.9, vignette: 0.5, warmth: 0.8 }}>
        <Env intensity={quality === 'high' ? 0.7 : 0.45} />
        <ambientLight color="#f3dcc8" intensity={0.3} />
        <hemisphereLight args={['#ffe6cc', '#3b2f55', 0.45]} />
        <pointLight position={[0, 6.5, 0]} color="#ffe2c0" intensity={18} distance={20} decay={1.5} />
        <Room quality={quality} />
        <Exhibits openedSet={openedSet} hot={hot} />
        <Suspense fallback={null}>{photos.map((ex) => <Photo key={ex.entry.id} ex={ex} />)}</Suspense>
        <mesh position={EGG_POS} rotation={[0, hallAngle(5), 0]}>
          <torusGeometry args={[0.32, 0.05, 8, 32]} />
          <meshStandardMaterial color="#EBCB91" metalness={0.8} roughness={0.25} />
        </mesh>
        {!reduced && <Particles count={quality === 'high' ? 160 : 70} colors={['#ffe9c8', '#fff6e6']} size={[1.5, 3]} drift={0.5} speed={0.4} opacity={0.5} spawn={(_, o) => o.set((Math.random() - 0.5) * 14, Math.random() * 6.5, (Math.random() - 0.5) * 14)} />}
        <Rig hall={hall} setHall={setHall} reduced={reduced} hot={hot} />
      </Stage>
      <HallTabs hall={hall} setHall={setHall} count={hallOpened} />
      <div className="hint" style={{ bottom: 'calc(150px + var(--sab))' }}>Нажми на экспонат · листай, чтобы перейти в другой зал</div>
    </div>
  );
}
