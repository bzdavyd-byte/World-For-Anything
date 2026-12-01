/* Окружение Сада нежности: вода, мостик, дорожка, растительность, холмы, бабочки. */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from '../../lib/rng';
import { fbm3, lathe } from '../geo';
import { meadow, stone, wing, wood } from '../textures';
import { glowTexture } from '../common3d';
import { FairyTree, StoneLantern } from '../islands3d';
import { BRIDGE, PATH, POND } from './layout';
import type { Quality } from '../../types';

export const R = 11;

/* ───────────── вода ───────────── */

export function Water() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        uniforms: { uTime: { value: 0 } },
        vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
        fragmentShader: /* glsl */ `
          uniform float uTime; varying vec2 vUv; varying vec3 vW;
          float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
          float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
            return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
          void main(){
            vec2 c = vUv - 0.5; float d = length(c) * 2.0;
            vec2 p = vW.xz * 1.3;
            float w = n(p + uTime*0.25) * 0.5 + n(p*2.3 - uTime*0.35) * 0.3 + n(p*5.0 + uTime*0.6)*0.2;
            // концентрические круги ряби
            float ring = sin(length(vW.xz - vec2(${(POND.x * R).toFixed(2)}, ${(POND.z * R).toFixed(2)}) ) * 6.0 - uTime*1.5) * 0.5 + 0.5;
            vec3 deep = vec3(0.14, 0.17, 0.38);
            vec3 sky = vec3(0.78, 0.6, 0.85);
            vec3 col = mix(deep, sky, smoothstep(0.25, 1.0, d) * 0.6 + w * 0.25);
            // отражение луны — вытянутая дорожка
            float moon = smoothstep(0.08, 0.0, abs(c.x + 0.12 + (w - 0.5) * 0.04)) * smoothstep(0.5, -0.2, c.y) * (0.5 + 0.5*w);
            col += vec3(1.0, 0.92, 0.85) * moon * 0.7;
            col += vec3(1.0) * pow(w, 6.0) * 0.6 * ring;
            // пена у берега
            col = mix(col, vec3(0.9, 0.88, 1.0), smoothstep(0.86, 0.98, d) * (0.4 + 0.6 * w));
            gl_FragColor = vec4(col, smoothstep(1.0, 0.96, d));
           gl_FragColor = linearToOutputTexel(vec4(pow(max(gl_FragColor.rgb, vec3(0.0)), vec3(2.2)), gl_FragColor.a)); }`,
      }),
    [],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame((_, dt) => (mat.uniforms.uTime.value += dt));
  return (
    <group position={[POND.x * R, 0.03, POND.z * R]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={mat}>
        <circleGeometry args={[POND.r * R, 64]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
        <ringGeometry args={[POND.r * R * 0.95, POND.r * R + 0.35, 48]} />
        <meshStandardMaterial color="#4a4366" roughness={1} />
      </mesh>
      <sprite position={[0.5, 0.25, 0.3]} scale={[2.2, 1.2, 1]}>
        <spriteMaterial map={glowTexture()} color="#cfd8ff" transparent opacity={0.25} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
    </group>
  );
}

/** Камни по берегу, камыши, кувшинки с лотосами. */
export function Shore() {
  const st = stone('#a89cc0', '#5a4f74');
  const d = useMemo(() => {
    const r = rng(41);
    const rocks: THREE.Matrix4[] = [], reeds: THREE.Matrix4[] = [], heads: THREE.Matrix4[] = [], pads: THREE.Matrix4[] = [], lotus: THREE.Matrix4[] = [];
    const o = new THREE.Object3D();
    const cx = POND.x * R, cz = POND.z * R, pr = POND.r * R;
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + r() * 0.2;
      // не ставим камни под мостом
      if (Math.abs(Math.sin(a)) < 0.2) continue;
      const dd = pr + 0.15 + r() * 0.25;
      o.position.set(cx + Math.cos(a) * dd, 0.05, cz + Math.sin(a) * dd);
      o.rotation.set(r() * 3, r() * 3, r() * 3);
      const s = 0.18 + r() * 0.25;
      o.scale.set(s * 1.3, s * 0.6, s);
      o.updateMatrix();
      rocks.push(o.matrix.clone());
    }
    for (let i = 0; i < 40; i++) {
      const a = Math.PI * (0.55 + r() * 0.8);
      const dd = pr * (0.85 + r() * 0.2);
      const x = cx + Math.cos(a) * dd, z = cz + Math.sin(a) * dd;
      const hgt = 0.7 + r() * 0.7;
      o.position.set(x, hgt / 2, z);
      o.rotation.set((r() - 0.5) * 0.25, 0, (r() - 0.5) * 0.25);
      o.scale.set(1, hgt, 1);
      o.updateMatrix();
      reeds.push(o.matrix.clone());
      if (i % 3 === 0) {
        o.position.set(x, hgt * 0.92, z);
        o.scale.set(1, 1, 1);
        o.updateMatrix();
        heads.push(o.matrix.clone());
      }
    }
    for (let i = 0; i < 9; i++) {
      const a = r() * Math.PI * 2, dd = pr * (0.25 + r() * 0.55);
      o.position.set(cx + Math.cos(a) * dd, 0.05, cz + Math.sin(a) * dd);
      o.rotation.set(-Math.PI / 2, 0, r() * 6);
      o.scale.setScalar(0.25 + r() * 0.2);
      o.updateMatrix();
      pads.push(o.matrix.clone());
      if (i % 2 === 0) {
        o.rotation.set(0, r() * 6, 0);
        o.position.y = 0.08;
        o.scale.setScalar(0.12);
        o.updateMatrix();
        lotus.push(o.matrix.clone());
      }
    }
    return { rocks, reeds, heads, pads, lotus };
  }, []);
  const refs = { rocks: useRef<THREE.InstancedMesh>(null), reeds: useRef<THREE.InstancedMesh>(null), heads: useRef<THREE.InstancedMesh>(null), pads: useRef<THREE.InstancedMesh>(null), lotus: useRef<THREE.InstancedMesh>(null) };
  useEffect(() => {
    (Object.keys(refs) as (keyof typeof refs)[]).forEach((k) => {
      d[k].forEach((m, i) => refs[k].current!.setMatrixAt(i, m));
      refs[k].current!.instanceMatrix.needsUpdate = true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d]);
  const lotusGeo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 8; i++) {
      const p = new THREE.SphereGeometry(0.5, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2);
      p.scale(0.45, 1.1, 1);
      p.rotateX(-0.6);
      p.translate(0, 0, 0.35);
      p.rotateY((i / 8) * Math.PI * 2);
      parts.push(p.toNonIndexed());
    }
    return mergeGeometries(parts)!;
  }, []);
  useEffect(() => () => lotusGeo.dispose(), [lotusGeo]);
  return (
    <group>
      <instancedMesh ref={refs.rocks} args={[undefined, undefined, d.rocks.length]}>
        <dodecahedronGeometry args={[1, 1]} />
        <meshStandardMaterial color="#c8bfdc" map={st.map} normalMap={st.normalMap} roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={refs.reeds} args={[undefined, undefined, d.reeds.length]}>
        <cylinderGeometry args={[0.012, 0.02, 1, 4]} />
        <meshStandardMaterial color="#5f8f62" roughness={1} />
      </instancedMesh>
      <instancedMesh ref={refs.heads} args={[undefined, undefined, d.heads.length]}>
        <capsuleGeometry args={[0.035, 0.14, 2, 6]} />
        <meshStandardMaterial color="#6b4a3a" roughness={1} />
      </instancedMesh>
      <instancedMesh ref={refs.pads} args={[undefined, undefined, d.pads.length]}>
        <circleGeometry args={[1, 14, 0, Math.PI * 1.82]} />
        <meshStandardMaterial color="#5d9a6e" roughness={0.6} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={refs.lotus} args={[lotusGeo, undefined, d.lotus.length]}>
        <meshStandardMaterial color="#ffd3e2" emissive="#f5a0c0" emissiveIntensity={0.6} side={THREE.DoubleSide} />
      </instancedMesh>
    </group>
  );
}

/* ───────────── мостик ───────────── */

export function Bridge() {
  const wd = wood('warm');
  const geo = useMemo(() => {
    const A = new THREE.Vector3(BRIDGE.from[0] * R - 0.3, 0.05, BRIDGE.from[1] * R);
    const B = new THREE.Vector3(BRIDGE.to[0] * R + 0.3, 0.05, BRIDGE.to[1] * R);
    const mid = A.clone().lerp(B, 0.5).setY(1.0);
    const curve = new THREE.QuadraticBezierCurve3(A, mid, B);
    const planks: THREE.BufferGeometry[] = [];
    const posts: THREE.BufferGeometry[] = [];
    const n = 22;
    const P = new THREE.Vector3(), T = new THREE.Vector3();
    const o = new THREE.Object3D();
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      curve.getPointAt(t, P);
      curve.getTangentAt(t, T);
      o.position.copy(P);
      o.lookAt(P.clone().add(T));
      o.updateMatrix();
      const b = new THREE.BoxGeometry(1.3, 0.07, 0.24).applyMatrix4(o.matrix);
      planks.push(b);
      if (i % 4 === 0) {
        for (const sg of [-1, 1]) {
          const p = new THREE.CylinderGeometry(0.05, 0.06, 0.75, 8).translate(P.x, P.y + 0.36, P.z + sg * 0.62);
          posts.push(p);
          posts.push(new THREE.SphereGeometry(0.075, 10, 8).translate(P.x, P.y + 0.78, P.z + sg * 0.62));
        }
      }
    }
    const rails: THREE.BufferGeometry[] = [];
    for (const sg of [-1, 1]) {
      const pts = curve.getSpacedPoints(24).map((p) => p.clone().add(new THREE.Vector3(0, 0.66, sg * 0.62)));
      rails.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.04, 6, false));
      // нижние балки — арка
      const pts2 = curve.getSpacedPoints(24).map((p) => p.clone().add(new THREE.Vector3(0, -0.12, sg * 0.5)));
      rails.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts2), 40, 0.07, 6, false));
    }
    return { planks: mergeGeometries(planks)!, posts: mergeGeometries(posts.map((p) => p.toNonIndexed()))!, rails: mergeGeometries(rails)! };
  }, []);
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo]);
  return (
    <group>
      <mesh geometry={geo.planks}>
        <meshStandardMaterial color="#b07a5a" map={wd.map} normalMap={wd.normalMap} roughness={0.7} />
      </mesh>
      <mesh geometry={geo.rails}>
        <meshStandardMaterial color="#c0505e" roughness={0.45} />
      </mesh>
      <mesh geometry={geo.posts}>
        <meshStandardMaterial color="#c0505e" roughness={0.45} />
      </mesh>
    </group>
  );
}

/** Каменная дорожка: плоские камни разной формы вдоль пути (кроме мостика). */
export function StonePath() {
  const st = stone('#d8cfe6', '#8a7fa6');
  const mats = useMemo(() => {
    const r = rng(9);
    const list: THREE.Matrix4[] = [];
    const o = new THREE.Object3D();
    for (let i = 0; i < PATH.length - 1; i++) {
      const a = PATH[i], b = PATH[i + 1];
      if (a[0] === BRIDGE.from[0] && b[0] === BRIDGE.to[0]) continue;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) * R;
      const n = Math.max(2, Math.round(len / 0.75));
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        const x = (a[0] + (b[0] - a[0]) * t) * R + (r() - 0.5) * 0.25;
        const z = (a[1] + (b[1] - a[1]) * t) * R + (r() - 0.5) * 0.25;
        o.position.set(x, 0.03, z);
        o.rotation.set(0, r() * 6, 0);
        o.scale.set(0.38 + r() * 0.15, 0.06, 0.3 + r() * 0.12);
        o.updateMatrix();
        list.push(o.matrix.clone());
      }
    }
    return list;
  }, []);
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    mats.forEach((m, i) => ref.current!.setMatrixAt(i, m));
    ref.current!.instanceMatrix.needsUpdate = true;
  }, [mats]);
  const g = useMemo(() => {
    const geo = new THREE.CylinderGeometry(1, 1, 1, 9, 1);
    const p = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i));
      const k = 0.85 + Math.sin(a * 3) * 0.08 + Math.cos(a * 5) * 0.06;
      p.setX(i, p.getX(i) * k);
      p.setZ(i, p.getZ(i) * k);
    }
    geo.computeVertexNormals();
    return geo;
  }, []);
  useEffect(() => () => g.dispose(), [g]);
  return (
    <instancedMesh ref={ref} args={[g, undefined, mats.length]}>
      <meshStandardMaterial color="#e0d8ec" map={st.map} normalMap={st.normalMap} roughness={0.85} />
    </instancedMesh>
  );
}

/* ───────────── растительность ───────────── */

/** Кусты (гортензии), светящиеся грибы, высокая трава по краю поляны. */
export function Vegetation({ quality }: { quality: Quality }) {
  const hi = quality === 'high';
  const blob = useMemo(() => {
    const g = new THREE.IcosahedronGeometry(1, 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      v.multiplyScalar(0.8 + fbm3(v.x * 2, v.y * 2, v.z * 2, 3, 5) * 0.45);
      p.setXYZ(i, v.x, Math.max(-0.3, v.y * 0.75), v.z);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  const mushroom = useMemo(() => {
    const cap = lathe([[0, 0.32], [0.18, 0.3], [0.26, 0.22], [0.24, 0.18], [0, 0.2]], 12);
    const stem = lathe([[0, 0], [0.06, 0], [0.05, 0.2], [0.04, 0.22], [0, 0.22]], 8);
    return { cap, stem };
  }, []);
  useEffect(() => () => { blob.dispose(); mushroom.cap.dispose(); mushroom.stem.dispose(); }, [blob, mushroom]);
  const d = useMemo(() => {
    const r = rng(77);
    const bushes: { m: THREE.Matrix4; c: string }[] = [];
    const blooms: { m: THREE.Matrix4; c: string }[] = [];
    const shrooms: { m: THREE.Matrix4; c: string }[] = [];
    const o = new THREE.Object3D();
    const nb = hi ? 46 : 24;
    for (let i = 0; i < nb; i++) {
      const a = r() * Math.PI * 2;
      const dd = R * (1.0 + r() * 0.16);
      const x = Math.cos(a) * dd, z = Math.sin(a) * dd;
      // не загораживаем вход дорожки
      if (Math.abs(a - Math.atan2(0.05, -1.05)) < 0.15 || Math.abs(a - Math.atan2(1.02, 0.26)) < 0.15) continue;
      const s = 0.45 + r() * 0.55;
      o.position.set(x, s * 0.35, z);
      o.rotation.set(0, r() * 6, 0);
      o.scale.set(s * 1.2, s, s * 1.2);
      o.updateMatrix();
      bushes.push({ m: o.matrix.clone(), c: ['#3f6f5a', '#4a7a62', '#5a6f8a', '#4f6a52'][i % 4] });
      // соцветия на кусте
      for (let k = 0; k < 4; k++) {
        const ba = r() * Math.PI * 2;
        o.position.set(x + Math.cos(ba) * s * 0.8, s * (0.5 + r() * 0.3), z + Math.sin(ba) * s * 0.8);
        o.scale.setScalar(s * (0.18 + r() * 0.1));
        o.updateMatrix();
        blooms.push({ m: o.matrix.clone(), c: ['#b8a1e3', '#f5b8d2', '#d6e5ff', '#fff1f5'][(i + k) % 4] });
      }
    }
    const ns = hi ? 30 : 14;
    for (let i = 0; i < ns; i++) {
      const a = r() * Math.PI * 2;
      const dd = R * (0.92 + r() * 0.12);
      o.position.set(Math.cos(a) * dd, 0, Math.sin(a) * dd);
      o.rotation.set((r() - 0.5) * 0.3, r() * 6, (r() - 0.5) * 0.3);
      o.scale.setScalar(0.6 + r() * 0.9);
      o.updateMatrix();
      shrooms.push({ m: o.matrix.clone(), c: ['#8fe0ff', '#f5a0d0', '#c9a8ff'][i % 3] });
    }
    return { bushes, blooms, shrooms };
  }, [hi]);
  const bRef = useRef<THREE.InstancedMesh>(null), flRef = useRef<THREE.InstancedMesh>(null), capRef = useRef<THREE.InstancedMesh>(null), stRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const c = new THREE.Color();
    d.bushes.forEach((b, i) => { bRef.current!.setMatrixAt(i, b.m); bRef.current!.setColorAt(i, c.set(b.c)); });
    d.blooms.forEach((b, i) => { flRef.current!.setMatrixAt(i, b.m); flRef.current!.setColorAt(i, c.set(b.c)); });
    d.shrooms.forEach((b, i) => {
      capRef.current!.setMatrixAt(i, b.m);
      capRef.current!.setColorAt(i, c.set(b.c));
      stRef.current!.setMatrixAt(i, b.m);
    });
    [bRef, flRef, capRef, stRef].forEach((r) => {
      r.current!.instanceMatrix.needsUpdate = true;
      if (r.current!.instanceColor) r.current!.instanceColor.needsUpdate = true;
    });
  }, [d]);
  return (
    <group>
      <instancedMesh ref={bRef} args={[blob, undefined, d.bushes.length]}>
        <meshStandardMaterial roughness={0.95} flatShading />
      </instancedMesh>
      <instancedMesh ref={flRef} args={[blob, undefined, d.blooms.length]}>
        <meshStandardMaterial roughness={0.8} emissive="#ffffff" emissiveIntensity={0.12} flatShading />
      </instancedMesh>
      <instancedMesh ref={capRef} args={[mushroom.cap, undefined, d.shrooms.length]}>
        <meshStandardMaterial emissive="#ffffff" emissiveIntensity={0.9} roughness={0.4} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={stRef} args={[mushroom.stem, undefined, d.shrooms.length]}>
        <meshStandardMaterial color="#f3eadf" roughness={0.8} />
      </instancedMesh>
    </group>
  );
}

/** Деревья вокруг поляны: сакура, глициния, тёмные кроны вдали. */
export function GardenTrees({ quality }: { quality: Quality }) {
  const trees = useMemo(() => {
    const r = rng(17);
    const n = quality === 'high' ? 14 : 9;
    return Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2 + r() * 0.25 + 0.2;
      const d = R * (2.0 + r() * 0.6);
      const kind = i % 3;
      return {
        p: [Math.cos(a) * d, 0, Math.sin(a) * d] as [number, number, number],
        h: 5 + r() * 3.5,
        seed: 100 + i,
        crown: ['#f2a7c3', '#c9a8ef', '#6f9f86'][kind],
        crown2: ['#ffd3e2', '#e2d0ff', '#8fbf9f'][kind],
      };
    });
  }, [quality]);
  return (
    <>
      {trees.map((t) => (
        <group key={t.seed} position={t.p}>
          <FairyTree seed={t.seed} height={t.h} crown={t.crown} crown2={t.crown2} clusters={quality === 'high' ? 26 : 16} glow={0.08} />
        </group>
      ))}
    </>
  );
}

/** Каменные фонари вдоль дорожки. */
export function Lanterns3D() {
  const spots: [number, number][] = [[-0.86, 0.02], [-0.06, 0.44], [0.32, 0.8], [0.6, -0.6]];
  return (
    <>
      {spots.map(([x, z], i) => (
        <group key={i} position={[x * R, 0, z * R]}>
          <StoneLantern s={2.2} />
          <sprite position={[0, 1.36, 0]} scale={[2.2, 2.2, 1]}>
            <spriteMaterial map={glowTexture()} color="#ffcf8a" transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} />
          </sprite>
          <pointLight position={[0, 1.36, 0]} color="#ffc98a" intensity={5} distance={7} decay={1.5} />
        </group>
      ))}
    </>
  );
}

/** Холмы до горизонта и далёкие парящие острова. */
export function Hills() {
  const mm = meadow();
  const geo = useMemo(() => {
    const g = new THREE.RingGeometry(R * 1.05, R * 7, 96, 12);
    const p = g.attributes.position as THREE.BufferAttribute;
    const col = new Float32Array(p.count * 3);
    const near = new THREE.Color('#5f8f7c'), far = new THREE.Color('#5a4a8a');
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i);
      const d = Math.hypot(x, y);
      const t = Math.max(0, (d - R * 1.05) / (R * 6));
      const hgt = Math.pow(t, 1.2) * 16 * (0.4 + fbm3(x * 0.05, y * 0.05, 1, 4, 3));
      p.setZ(i, hgt);
      c.copy(near).lerp(far, Math.min(1, t * 1.6));
      col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.rotateX(-Math.PI / 2);
    g.computeVertexNormals();
    return g;
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors map={mm.map} normalMap={mm.normalMap} roughness={1} />
    </mesh>
  );
}

/** Главная поляна с текстурой травы и земли. */
export function Meadow() {
  const mm = meadow();
  useMemo(() => mm.map.repeat.set(6, 6), [mm]);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[R * 1.1, 64]} />
      <meshStandardMaterial color="#9fc8b0" map={mm.map} normalMap={mm.normalMap} roughness={1} />
    </mesh>
  );
}

/* ───────────── бабочки ───────────── */

export function Butterfly({ seed }: { seed: number }) {
  const ref = useRef<THREE.Group>(null);
  const l = useRef<THREE.Mesh>(null);
  const r = useRef<THREE.Mesh>(null);
  const hue = ['#b8a1e3', '#f5b8d2', '#EBCB91', '#8fd0ff', '#ff9fb8'][seed % 5];
  const tex = wing(hue);
  const geo = useMemo(() => new THREE.PlaneGeometry(0.5, 0.5).translate(0.25, 0, 0), []);
  useEffect(() => () => geo.dispose(), [geo]);
  const prev = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 0.3 + seed * 10;
    const g = ref.current!;
    prev.copy(g.position);
    g.position.set(Math.sin(t * 0.7) * 6 + Math.sin(t * 1.9) * 1.5, 1.0 + Math.sin(t * 2.3) * 0.5 + Math.sin(t * 5.1) * 0.1, Math.cos(t * 0.5) * 5 + Math.cos(t * 1.3) * 1.2);
    const dir = g.position.clone().sub(prev);
    if (dir.lengthSq() > 1e-6) g.rotation.y = Math.atan2(dir.x, dir.z);
    const f = Math.sin(clock.elapsedTime * 16 + seed) * 1.1 + 0.2;
    l.current!.rotation.z = f;
    r.current!.rotation.z = Math.PI - f;
  });
  return (
    <group ref={ref} scale={0.6}>
      <group rotation={[Math.PI / 2 - 0.4, 0, Math.PI / 2]}>
        <mesh ref={l} geometry={geo}>
          <meshBasicMaterial map={tex} transparent side={THREE.DoubleSide} alphaTest={0.3} />
        </mesh>
        <mesh ref={r} geometry={geo}>
          <meshBasicMaterial map={tex} transparent side={THREE.DoubleSide} alphaTest={0.3} />
        </mesh>
      </group>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <capsuleGeometry args={[0.025, 0.2, 2, 6]} />
        <meshBasicMaterial color="#2a1f45" />
      </mesh>
    </group>
  );
}

