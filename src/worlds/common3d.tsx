/* Общие 3D-инструменты: мягкие частицы, небо-градиент, выбор объектов по экрану, управление взглядом. */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

/* ───── мягкое свечение: одна текстура на всё приложение ───── */
let glowTex: THREE.Texture | null = null;
export function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.18, 'rgba(255,255,255,0.75)');
  gr.addColorStop(0.45, 'rgba(255,255,255,0.18)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

/* ───── облако частиц одним draw call: мерцание + дрейф в шейдере ───── */
const particleVert = /* glsl */ `
  attribute float aSize; attribute float aSeed; attribute vec3 aColor;
  uniform float uTime; uniform float uPixel; uniform float uDrift; uniform float uTwinkle;
  varying vec3 vColor; varying float vAlpha;
  void main(){
    vec3 p = position;
    p.x += sin(uTime*0.35 + aSeed*12.0) * uDrift;
    p.y += sin(uTime*0.27 + aSeed*7.0) * uDrift * 0.8;
    p.z += cos(uTime*0.31 + aSeed*9.0) * uDrift;
    vec4 mv = modelViewMatrix * vec4(p,1.0);
    gl_Position = projectionMatrix * mv;
    float tw = mix(1.0, 0.55 + 0.45*sin(uTime*(1.2+aSeed*2.5) + aSeed*40.0), uTwinkle);
    gl_PointSize = aSize * uPixel * tw * (60.0 / -mv.z);
    vColor = aColor; vAlpha = tw;
  }`;
const particleFrag = /* glsl */ `
  uniform sampler2D uTex; uniform float uOpacity;
  varying vec3 vColor; varying float vAlpha;
  void main(){
    vec4 t = texture2D(uTex, gl_PointCoord);
    gl_FragColor = vec4(vColor * t.rgb, t.a * vAlpha * uOpacity);
   gl_FragColor = linearToOutputTexel(vec4(pow(max(gl_FragColor.rgb, vec3(0.0)), vec3(2.2)), gl_FragColor.a)); }`;

export interface ParticleOpts {
  count: number;
  colors: string[];
  size: [number, number];
  spawn: (i: number, out: THREE.Vector3) => void;
  drift?: number;
  twinkle?: number;
  opacity?: number;
}

export function Particles({ count, colors, size, spawn, drift = 0.2, twinkle = 1, opacity = 1, speed = 1 }: ParticleOpts & { speed?: number }) {
  const ref = useRef<THREE.ShaderMaterial>(null);
  const { gl } = useThree();
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const sz = new Float32Array(count);
    const sd = new Float32Array(count);
    const v = new THREE.Vector3();
    const cs = colors.map((c) => new THREE.Color(c));
    for (let i = 0; i < count; i++) {
      spawn(i, v);
      pos.set([v.x, v.y, v.z], i * 3);
      const c = cs[i % cs.length];
      col.set([c.r, c.g, c.b], i * 3);
      sz[i] = size[0] + Math.random() * (size[1] - size[0]);
      sd[i] = Math.random();
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
    g.setAttribute('aSeed', new THREE.BufferAttribute(sd, 1));
    return g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);
  useEffect(() => () => geo.dispose(), [geo]);
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPixel: { value: gl.getPixelRatio() },
      uDrift: { value: drift },
      uTwinkle: { value: twinkle },
      uOpacity: { value: opacity },
      uTex: { value: glowTexture() },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  useEffect(() => {
    uniforms.uOpacity.value = opacity;
  }, [opacity, uniforms]);
  useFrame((_, dt) => {
    uniforms.uTime.value += dt * speed;
  });
  return (
    <points geometry={geo} frustumCulled={false}>
      <shaderMaterial ref={ref} uniforms={uniforms} vertexShader={particleVert} fragmentShader={particleFrag} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
}

/* ───── небесная сфера с вертикальным градиентом ───── */
export function SkyDome({ top, mid, bottom, radius = 180 }: { top: string; mid: string; bottom: string; radius?: number }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: { uTop: { value: new THREE.Color(top) }, uMid: { value: new THREE.Color(mid) }, uBot: { value: new THREE.Color(bottom) } },
        vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
        fragmentShader: `uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uBot; varying vec3 vP;
          void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(uMid, uTop, smoothstep(0.0, 0.7, h)) : mix(uMid, uBot, smoothstep(0.0, 0.5, -h)); gl_FragColor = vec4(c,1.0); gl_FragColor = linearToOutputTexel(vec4(pow(max(gl_FragColor.rgb, vec3(0.0)), vec3(2.2)), gl_FragColor.a)); } `,
      }),
    [top, mid, bottom],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  return (
    <mesh material={mat} renderOrder={-10}>
      <sphereGeometry args={[radius, 32, 16]} />
    </mesh>
  );
}

/* ───── нежная туманность (спрайт с процедурной текстурой) ───── */
const nebulaCache = new Map<string, THREE.Texture>();
export function nebulaTexture(seed: number) {
  const key = String(seed);
  if (nebulaCache.has(key)) return nebulaCache.get(key)!;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 26; i++) {
    const x = 128 + (rnd() - 0.5) * 140;
    const y = 128 + (rnd() - 0.5) * 140;
    const r = 30 + rnd() * 80;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(255,255,255,${0.05 + rnd() * 0.07})`);
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 256);
  }
  // мягкая круглая маска — без квадратных краёв
  g.globalCompositeOperation = 'destination-in';
  const mask = g.createRadialGradient(128, 128, 20, 128, 128, 128);
  mask.addColorStop(0, 'rgba(0,0,0,1)');
  mask.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = mask;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  nebulaCache.set(key, t);
  return t;
}

export function Nebula({ position, scale, color, seed, opacity = 0.8 }: { position: [number, number, number]; scale: number; color: string; seed: number; opacity?: number }) {
  return (
    <sprite position={position} scale={[scale, scale, 1]}>
      <spriteMaterial map={nebulaTexture(seed)} color={color} transparent opacity={opacity} depthWrite={false} blending={THREE.AdditiveBlending} />
    </sprite>
  );
}

/* ───── выбор объекта по ближайшей экранной точке (удобно на тач-экранах) ───── */
export function useScreenPick(opts: {
  count: number;
  getWorldPos: (i: number, out: THREE.Vector3) => boolean; // false — объект недоступен
  onPick: (i: number) => void;
  onMiss?: (ndc: THREE.Vector2, e: PointerEvent) => void;
  onHover?: (i: number | null) => void;
  radius?: number;
}) {
  const { gl, camera } = useThree();
  const o = useRef(opts);
  o.current = opts;
  useEffect(() => {
    const el = gl.domElement;
    const v = new THREE.Vector3();
    let down: { x: number; y: number; t: number } | null = null;
    const nearest = (cx: number, cy: number) => {
      const r = el.getBoundingClientRect();
      const rad = o.current.radius ?? (matchMedia('(pointer: coarse)').matches ? 30 : 20);
      let best = -1;
      let bd = rad * rad;
      for (let i = 0; i < o.current.count; i++) {
        if (!o.current.getWorldPos(i, v)) continue;
        v.project(camera);
        if (v.z > 1 || v.z < -1) continue;
        const sx = ((v.x + 1) / 2) * r.width + r.left;
        const sy = ((1 - v.y) / 2) * r.height + r.top;
        const d = (sx - cx) ** 2 + (sy - cy) ** 2;
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
      return best;
    };
    const pd = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY, t: performance.now() };
    };
    const pu = (e: PointerEvent) => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      down = null;
      if (moved > 10) return;
      const i = nearest(e.clientX, e.clientY);
      if (i >= 0) o.current.onPick(i);
      else if (o.current.onMiss) {
        const r = el.getBoundingClientRect();
        o.current.onMiss(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), e);
      }
    };
    let raf = 0;
    const pm = (e: PointerEvent) => {
      if (!o.current.onHover || e.pointerType !== 'mouse') return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const i = nearest(e.clientX, e.clientY);
        o.current.onHover?.(i >= 0 ? i : null);
        el.style.cursor = i >= 0 ? 'pointer' : '';
      });
    };
    el.addEventListener('pointerdown', pd);
    el.addEventListener('pointerup', pu);
    el.addEventListener('pointermove', pm);
    return () => {
      el.removeEventListener('pointerdown', pd);
      el.removeEventListener('pointerup', pu);
      el.removeEventListener('pointermove', pm);
      cancelAnimationFrame(raf);
    };
  }, [gl, camera]);
}

/* ───── осмотр сцены перетаскиванием (рыскание/тангаж с инерцией) ───── */
export function useDragLook(opts: { yaw: [number, number]; pitch: [number, number]; sensitivity?: number; enabled?: boolean }) {
  const { gl } = useThree();
  const state = useRef({ yaw: 0, pitch: 0, vy: 0, vp: 0, dragging: false, lx: 0, ly: 0 });
  const o = useRef(opts);
  o.current = opts;
  useEffect(() => {
    const el = gl.domElement;
    const s = state.current;
    const down = (e: PointerEvent) => {
      if (o.current.enabled === false) return;
      s.dragging = true;
      s.lx = e.clientX;
      s.ly = e.clientY;
    };
    const move = (e: PointerEvent) => {
      if (!s.dragging) return;
      const k = (o.current.sensitivity ?? 1) * 0.004;
      const dx = e.clientX - s.lx;
      const dy = e.clientY - s.ly;
      s.lx = e.clientX;
      s.ly = e.clientY;
      s.vy = -dx * k;
      s.vp = -dy * k;
      s.yaw += s.vy;
      s.pitch += s.vp;
    };
    const up = () => (s.dragging = false);
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [gl]);
  useFrame((_, dt) => {
    const s = state.current;
    if (!s.dragging) {
      s.yaw += s.vy;
      s.pitch += s.vp;
      const damp = Math.pow(0.02, dt);
      s.vy *= damp;
      s.vp *= damp;
    }
    const { yaw, pitch } = o.current;
    s.yaw = THREE.MathUtils.clamp(s.yaw, yaw[0], yaw[1]);
    s.pitch = THREE.MathUtils.clamp(s.pitch, pitch[0], pitch[1]);
  });
  return state;
}

export { rng } from '../lib/rng';

export function disposeObject(o: THREE.Object3D) {
  o.traverse((n) => {
    const m = n as THREE.Mesh;
    m.geometry?.dispose?.();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
    else mat?.dispose?.();
  });
}
