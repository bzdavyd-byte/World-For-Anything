import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import gsap from 'gsap';
import { Stage } from '../../scenes/Stage';
import type { SceneProps } from '../../scenes/WorldView';
import { CONTENT, SPECIAL } from '../../content';
import { PREFIX, useSave, worldProgress } from '../../lib/store';
import { useFocusRequest } from '../../lib/ui';
import { egg, reveal } from '../../lib/actions';
import { Particles, SkyDome, glowTexture, useDragLook, useScreenPick } from '../common3d';
import { Clouds } from '../fx';
import { FloatingIsland, StoneLantern } from '../islands3d';
import { taperedTube, lathe } from '../geo';
import { bark, foliage } from '../textures';
import { rng } from '../../lib/rng';
import { IconSeason } from '../../ui/icons';
import { SEASONS, TREE, currentSeason } from './layout';
import type { Quality } from '../../types';

const S = 1.25; // масштаб дерева
const TOP = 0.25; // высота поверхности острова
const v3 = (p: [number, number, number]) => new THREE.Vector3(p[0] * S, p[1] * S + TOP, p[2] * S);

/** Ствол из переплетённых прядей, ветви и корни — гладкие сужающиеся трубки с корой. */
function Wood({ quality }: { quality: Quality }) {
  const hi = quality === 'high';
  const geo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    for (const c of TREE.chains) {
      const curve = new THREE.CatmullRomCurve3(c.pts.map(v3));
      const segs = c.depth === 0 ? 40 : c.depth < 2 ? 16 : 8;
      const radial = c.depth === 0 ? (hi ? 18 : 12) : c.depth < 3 ? 8 : 5;
      const r0 = c.r0 * S, r1 = c.r1 * S;
      if (c.depth === 0) {
        // три пряди, обвивающие сердцевину
        parts.push(taperedTube(curve, segs, radial, (t) => (r0 + (r1 - r0) * t) * 0.78 * (1 + Math.max(0, 0.12 - t) * 6), 0.6, 0.25, 3));
        for (let k = 0; k < 3; k++) {
          const pts: THREE.Vector3[] = [];
          for (let i = 0; i <= 30; i++) {
            const t = i / 30;
            const p = curve.getPointAt(Math.min(0.97, t));
            const rr = (r0 + (r1 - r0) * t) * 0.55;
            const a = k * 2.094 + t * 5.0;
            pts.push(p.add(new THREE.Vector3(Math.cos(a) * rr, 0, Math.sin(a) * rr)));
          }
          parts.push(taperedTube(new THREE.CatmullRomCurve3(pts), 60, hi ? 10 : 7, (t) => (r0 * 0.42) * (1 - t * 0.7) * (1 + Math.max(0, 0.08 - t) * 8), 0.6, 0.2, 5 + k));
        }
      } else {
        parts.push(taperedTube(curve, segs, radial, (t) => r0 + (r1 - r0) * t, 0.6, c.depth < 2 ? 0.2 : 0, c.depth));
      }
    }
    for (const c of TREE.roots) {
      const curve = new THREE.CatmullRomCurve3(c.pts.map((p) => new THREE.Vector3(p[0] * S, p[1] * S + TOP, p[2] * S)));
      parts.push(taperedTube(curve, 24, 8, (t) => (c.r0 + (c.r1 - c.r0) * Math.pow(t, 0.7)) * S, 0.6, 0.25, 9));
    }
    const g = mergeGeometries(parts)!;
    parts.forEach((p) => p.dispose());
    return g;
  }, [hi]);
  useEffect(() => () => geo.dispose(), [geo]);
  const bk = bark('#7a5a80', '#2c1f33');
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial color="#c9b0c8" map={bk.map} normalMap={bk.normalMap} normalScale={new THREE.Vector2(1.4, 1.4)} roughness={0.85} emissive="#2a1838" emissiveIntensity={0.25} />
    </mesh>
  );
}

/** Густая крона: сотни карточек листвы/цветов вокруг концов ветвей, колышутся от ветра. */
function Canopy({ season, glow, quality }: { season: number; glow: number; quality: Quality }) {
  const count = quality === 'high' ? 1700 : 750;
  const tex = foliage(season === 0 ? 'blossom' : 'leaf');
  const ref = useRef<THREE.InstancedMesh>(null);
  const shader = useRef<{ uniforms: { uTime: { value: number } } } | null>(null);
  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.05 });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = { value: 0 };
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         #ifdef USE_INSTANCING
           vec3 ip = instanceMatrix[3].xyz;
           float sw = sin(uTime * 1.2 + ip.x * 0.8 + ip.y * 0.5) * 0.06 + sin(uTime * 2.7 + ip.z) * 0.02;
           transformed += vec3(sw, sw * 0.3, sw * 0.6) * (1.0 + position.y);
         #endif`,
      );
      shader.current = sh as unknown as { uniforms: { uTime: { value: number } } };
    };
    return m;
  }, [tex]);
  useEffect(() => () => mat.dispose(), [mat]);
  const geo = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  useEffect(() => () => geo.dispose(), [geo]);
  const layout = useMemo(() => {
    const r = rng(55);
    const items: { p: THREE.Vector3; q: THREE.Euler; s: number; shade: number }[] = [];
    const centers = TREE.canopy;
    for (let i = 0; i < count; i++) {
      const c = centers[i % centers.length];
      const u = r() * Math.PI * 2, v = Math.acos(2 * r() - 1), rad = Math.cbrt(r()) * c.s * 1.6;
      const p = new THREE.Vector3(c.p[0] + Math.sin(v) * Math.cos(u) * rad, c.p[1] + Math.cos(v) * rad * 0.7, c.p[2] + Math.sin(v) * Math.sin(u) * rad);
      // внутренние карточки темнее — объём кроны
      const shade = 0.62 + 0.38 * Math.min(1, rad / (c.s * 1.2));
      items.push({ p: new THREE.Vector3(p.x * S, p.y * S + TOP, p.z * S), q: new THREE.Euler(r() * 3, r() * 3, r() * 3), s: 0.75 + r() * 0.6, shade });
    }
    return items;
  }, [count]);
  useEffect(() => {
    const o = new THREE.Object3D();
    layout.forEach((it, i) => {
      o.position.copy(it.p);
      o.rotation.copy(it.q);
      o.scale.setScalar(it.s * (season === 3 ? 0.7 : 1));
      o.updateMatrix();
      ref.current!.setMatrixAt(i, o.matrix);
    });
    ref.current!.instanceMatrix.needsUpdate = true;
  }, [layout, season]);
  useEffect(() => {
    const c = new THREE.Color();
    const pal = SEASONS[season].leaf;
    layout.forEach((it, i) => {
      c.set(pal[i % pal.length]).multiplyScalar(it.shade);
      ref.current!.setColorAt(i, c);
    });
    if (ref.current!.instanceColor) ref.current!.instanceColor.needsUpdate = true;
  }, [layout, season]);
  useFrame((_, dt) => {
    if (shader.current) shader.current.uniforms.uTime.value += dt;
    mat.emissive.set(SEASONS[season].canopy);
    mat.emissiveIntensity = 0.12 + glow * 0.3;
  });
  return <instancedMesh ref={ref} args={[geo, mat, count]} frustumCulled={false} />;
}

/** 200 интерактивных листьев-сердечек: светятся, открытые — золотые. */
function Leaves({ season, openedIdx, falling }: { season: number; openedIdx: Set<number>; falling: React.MutableRefObject<{ i: number; t: number } | null> }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => leafShape(), []);
  useEffect(() => () => geo.dispose(), [geo]);
  const o = useMemo(() => new THREE.Object3D(), []);
  const col = useMemo(() => new THREE.Color(), []);
  useEffect(() => {
    TREE.leaves.forEach((_, i) => {
      const opened = openedIdx.has(i);
      col.set(opened ? '#ffe9a8' : SEASONS[season].leaf[i % 4]);
      if (!opened) col.lerp(new THREE.Color('#ffffff'), 0.25);
      ref.current!.setColorAt(i, col);
    });
    if (ref.current!.instanceColor) ref.current!.instanceColor.needsUpdate = true;
  }, [season, openedIdx, col]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    TREE.leaves.forEach((l, i) => {
      const sway = Math.sin(t * 1.3 + i * 0.7) * 0.18;
      o.position.copy(v3(l.p));
      o.rotation.set(l.tilt + sway, l.rot, sway * 0.6);
      let sc = l.s * 2.1 * (openedIdx.has(i) ? 1.1 + Math.sin(t * 2 + i) * 0.06 : 1);
      if (falling.current?.i === i && t - falling.current.t < 2.2) sc = 0.0001;
      o.scale.setScalar(sc);
      o.updateMatrix();
      ref.current!.setMatrixAt(i, o.matrix);
    });
    ref.current!.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[geo, undefined, 200]} frustumCulled={false}>
      <meshStandardMaterial side={THREE.DoubleSide} roughness={0.5} emissive="#ffd890" emissiveIntensity={0.55} />
    </instancedMesh>
  );
}

function leafShape() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.18, 0.08, 0.2, 0.28, 0, 0.38);
  shape.bezierCurveTo(-0.2, 0.28, -0.18, 0.08, 0, 0);
  const g = new THREE.ShapeGeometry(shape, 8);
  // лёгкий изгиб листа
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.abs(p.getX(i)) * 0.35);
  g.computeVertexNormals();
  return g;
}

/** Сорванный лист: падает по спирали и превращается в маленький конверт. */
function FallingLeaf({ falling, season }: { falling: React.MutableRefObject<{ i: number; t: number } | null>; season: number }) {
  const leaf = useRef<THREE.Mesh>(null);
  const env = useRef<THREE.Group>(null);
  const geo = useMemo(() => leafShape(), []);
  useEffect(() => () => geo.dispose(), [geo]);
  useFrame(({ clock }) => {
    const f = falling.current;
    const L = leaf.current!, E = env.current!;
    if (!f) {
      L.visible = E.visible = false;
      return;
    }
    const k = (clock.elapsedTime - f.t) / 1.9;
    if (k > 1.25) {
      L.visible = E.visible = false;
      return;
    }
    const l = TREE.leaves[f.i];
    const start = v3(l.p);
    const p = Math.min(1, k);
    const e = 1 - Math.pow(1 - p, 2);
    const x = start.x + Math.sin(p * 9) * 0.6 * (1 - p);
    const y = start.y - e * (start.y - 2.2);
    const z = start.z + 1.6 * e + Math.cos(p * 9) * 0.4 * (1 - p);
    L.position.set(x, y, z);
    L.rotation.set(Math.sin(p * 12) * 1.2, p * 6, Math.cos(p * 10));
    L.scale.setScalar(2.4 * (1 - Math.max(0, (p - 0.7) / 0.3)));
    L.visible = p < 1;
    E.visible = p > 0.7;
    E.position.set(x, y + 0.2, z);
    E.rotation.set(0, Math.sin(clock.elapsedTime * 2) * 0.2, 0);
    E.scale.setScalar(Math.min(1, (p - 0.7) / 0.3) * 0.9 + Math.max(0, k - 1) * 0.4);
    (L.material as THREE.MeshStandardMaterial).color.set(SEASONS[season].leaf[f.i % 4]);
  });
  return (
    <group>
      <mesh ref={leaf} geometry={geo} visible={false}>
        <meshStandardMaterial side={THREE.DoubleSide} emissive="#ffe2a8" emissiveIntensity={0.6} />
      </mesh>
      <group ref={env} visible={false}>
        <mesh>
          <boxGeometry args={[0.7, 0.46, 0.02]} />
          <meshStandardMaterial color="#fff4e6" emissive="#ffe8c8" emissiveIntensity={0.5} />
        </mesh>
        <mesh position={[0, 0, 0.012]}>
          <circleGeometry args={[0.07, 16]} />
          <meshStandardMaterial color="#a55a6f" />
        </mesh>
      </group>
    </group>
  );
}

/** Фонарики, свисающие с ветвей, и светлячки вокруг кроны. */
function HangingLanterns() {
  const pts = useMemo(() => {
    const r = rng(12);
    return TREE.tips.filter((t) => t.depth === 2 || t.depth === 3).filter(() => r() < 0.35).slice(0, 14).map((t) => ({ p: v3(t.p), len: 0.4 + r() * 0.6, ph: r() * 6 }));
  }, []);
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFrame(({ clock }) => {
    refs.current.forEach((g, i) => g && (g.rotation.z = Math.sin(clock.elapsedTime * 1.1 + pts[i].ph) * 0.12));
  });
  return (
    <>
      {pts.map((l, i) => (
        <group key={i} ref={(el) => (refs.current[i] = el)} position={l.p}>
          <mesh position={[0, -l.len / 2, 0]}>
            <cylinderGeometry args={[0.006, 0.006, l.len, 3]} />
            <meshBasicMaterial color="#3a2d40" />
          </mesh>
          <mesh position={[0, -l.len - 0.1, 0]}>
            <sphereGeometry args={[0.11, 12, 10]} />
            <meshStandardMaterial color="#ffd9a0" emissive="#ffb860" emissiveIntensity={2.4} />
          </mesh>
          <sprite position={[0, -l.len - 0.1, 0]} scale={[0.9, 0.9, 1]}>
            <spriteMaterial map={glowTexture()} color="#ffcf8a" transparent opacity={0.6} depthWrite={false} blending={THREE.AdditiveBlending} />
          </sprite>
        </group>
      ))}
    </>
  );
}

/** Остров под деревом: детальная скала, водопад, цветы, грибы, фонари. */
function Island({ glow, quality }: { glow: number; quality: Quality }) {
  const shroom = useMemo(() => ({ cap: lathe([[0, 0.32], [0.18, 0.3], [0.26, 0.22], [0.24, 0.18], [0, 0.2]], 12), stem: lathe([[0, 0], [0.06, 0], [0.05, 0.2], [0, 0.22]], 8) }), []);
  useEffect(() => () => { shroom.cap.dispose(); shroom.stem.dispose(); }, [shroom]);
  const spots = useMemo(() => {
    const r = rng(8);
    return Array.from({ length: 16 }, () => {
      const a = r() * Math.PI * 2, d = 2.6 + r() * 2.2;
      return { p: [Math.cos(a) * d, TOP - 0.05, Math.sin(a) * d] as [number, number, number], s: 0.8 + r() * 1.2, c: ['#8fe0ff', '#f5a0d0', '#c9a8ff'][Math.floor(r() * 3)] };
    });
  }, []);
  return (
    <group>
      <group scale={[1, 1, 1]}>
        <FloatingIsland seed={91} radius={6} depth={8} quality={quality} waterfall={Math.PI / 2 + 0.45} grass={['#3f7a62', '#6aa888', '#e8a8c0']} glowDrips="#B8E0D2" />
      </group>
      {spots.map((m, i) => (
        <group key={i} position={m.p} scale={m.s}>
          <mesh geometry={shroom.stem}><meshStandardMaterial color="#f3eadf" /></mesh>
          <mesh geometry={shroom.cap}><meshStandardMaterial color={m.c} emissive={m.c} emissiveIntensity={0.6 + glow * 0.8} /></mesh>
        </group>
      ))}
      {[[-3.6, 2.4], [3.4, 3.0]].map(([x, z], i) => (
        <group key={i} position={[x, TOP - 0.05, z]}>
          <StoneLantern s={2} />
          <pointLight position={[0, 1.3, 0]} color="#ffc070" intensity={4} distance={6} />
        </group>
      ))}
    </group>
  );
}

function SeasonFall({ season, quality }: { season: number; quality: Quality }) {
  const kind = SEASONS[season].fall;
  const count = quality === 'high' ? 120 : 60;
  const colors = kind === 'snow' ? ['#ffffff', '#e8f1ff'] : kind === 'petal' ? ['#ffd3e2', '#f9c3d6'] : kind === 'leaf' ? ['#f0a060', '#e8705a'] : ['#ffe9a8', '#fff6d0'];
  return (
    <Particles
      key={kind}
      count={count}
      colors={colors}
      size={kind === 'firefly' ? [3, 6] : [1.5, 3]}
      drift={kind === 'firefly' ? 0.8 : 1.6}
      speed={kind === 'snow' ? 0.5 : 0.8}
      spawn={(_, o) => o.set((Math.random() - 0.5) * 12, 1 + Math.random() * 10, (Math.random() - 0.5) * 12)}
    />
  );
}

function Rig({ falling, reduced, setFalling }: { falling: React.MutableRefObject<{ i: number; t: number } | null>; reduced: boolean; setFalling: (i: number) => void }) {
  const { camera, size, clock } = useThree();
  const look = useDragLook({ yaw: [-Math.PI * 3, Math.PI * 3], pitch: [-0.15, 0.3], sensitivity: 0.9 });
  const aspect = size.width / size.height;
  const dist = aspect < 0.8 ? 30 : 21;
  const zoom = useRef({ k: 0 });
  const ids = CONTENT.tree;
  const v = useMemo(() => new THREE.Vector3(), []);
  const want = useMemo(() => new THREE.Vector3(), []);
  const first = useRef(true);

  const pick = (i: number) => {
    falling.current = { i, t: clock.elapsedTime };
    setFalling(i);
    if (!reduced) gsap.fromTo(zoom.current, { k: 0 }, { k: 1, duration: 1.2, yoyo: true, repeat: 1, ease: 'sine.inOut' });
    reveal(ids[i].id, reduced ? 100 : 2000);
  };
  useFocusRequest(PREFIX.tree, (id) => {
    const i = ids.findIndex((e) => e.id === id);
    if (i >= 0) pick(i);
  });
  useScreenPick({
    count: 201,
    radius: aspect < 0.8 ? 20 : 18,
    getWorldPos: (i, o) => {
      if (i === 200) {
        o.set(0, TOP + 1.6, 0.9);
        return true;
      }
      o.copy(v3(TREE.leaves[i].p));
      return true;
    },
    onPick: (i) => (i === 200 ? egg('leaf', SPECIAL.eggs.leaf) : pick(i)),
  });
  useFrame((_, dt) => {
    look.current.yaw += dt * 0.025;
    const s = look.current;
    const d = dist - zoom.current.k * 5;
    // низкий ракурс снизу вверх — дерево ощущается огромным
    want.set(Math.sin(s.yaw) * d, 3.2 + s.pitch * 10, Math.cos(s.yaw) * d);
    if (first.current) {
      first.current = false;
      camera.position.copy(want).add(new THREE.Vector3(0, 6, 6));
    }
    camera.position.lerp(want, 1 - Math.exp(-dt * 2.5));
    camera.lookAt(v.set(0, aspect < 0.8 ? 5.6 : 5.9, 0));
  });
  return null;
}

export default function Tree3D({ quality, reduced }: SceneProps) {
  const data = useSave();
  const [season, setSeason] = useState(currentSeason());
  const falling = useRef<{ i: number; t: number } | null>(null);
  const [, setFallTick] = useState(0);
  const openedIdx = useMemo(() => {
    const s = new Set<number>();
    CONTENT.tree.forEach((e, i) => data.opened.includes(e.id) && s.add(i));
    return s;
  }, [data.opened]);
  const p = worldProgress(data, 'tree');
  const glow = p.opened / p.total;
  const hi = quality === 'high';
  return (
    <div className="flat" data-testid="tree-3d">
      <Stage quality={quality} label="Дерево благодарности" camera={{ fov: 50, position: [0, 5, 14], far: 400 }} background="#1c1640" bloom={{ strength: 0.6, radius: 0.6, threshold: 0.85, vignette: 0.5, warmth: 0.6 }}>
        <SkyDome top="#0f0b2a" mid="#45367a" bottom="#a77fb8" radius={160} />
        <fog attach="fog" args={['#3e3070', 30, 120]} />
        <ambientLight color="#d9c6f2" intensity={0.35 + glow * 0.35} />
        <hemisphereLight args={['#ffd9e8', '#2a2246', 0.55]} />
        <directionalLight position={[8, 16, 10]} color="#fff1e0" intensity={1.3} />
        <directionalLight position={[-10, 6, -12]} color="#9fb0ff" intensity={0.6} />
        <pointLight position={[0, 7, 2]} color="#ffd9a0" intensity={10 + glow * 40} distance={18} decay={1.4} />
        <Particles count={hi ? 900 : 400} colors={['#FFF1F5', '#D6E5FF', '#EBCB91']} size={[2, 5]} drift={0} spawn={(_, o) => o.setFromSphericalCoords(110 + Math.random() * 30, Math.acos(Math.random() * 1.4 - 0.4), Math.random() * Math.PI * 2)} />
        <Clouds count={hi ? 50 : 24} area={140} y={-14} yJitter={4} size={[14, 26]} opacity={0.6} light="#c9b4e8" shadow="#3b2f6e" seed={11} avoid={10} />
        <Clouds count={hi ? 10 : 5} area={140} y={10} yJitter={10} size={[10, 18]} opacity={0.35} light="#ffd6e6" shadow="#5a4a8a" seed={13} avoid={30} />
        {[[-28, 4, -34, 0.9, 120], [30, -2, -38, 1.1, 121], [-14, -8, -48, 0.7, 122], [22, 9, -60, 0.8, 123]].map(([x, y, z, s, seed]) => (
          <group key={seed} position={[x, y, z]} scale={s}>
            <FloatingIsland seed={seed} radius={2.6} depth={4.2} quality="medium" waterfall={seed % 2 ? Math.PI / 2 : null} rockColors={['#5a4a7e', '#33285c', '#120d28']} />
          </group>
        ))}
        <Island glow={glow} quality={quality} />
        <Wood quality={quality} />
        <Canopy season={season} glow={glow} quality={quality} />
        <Leaves season={season} openedIdx={openedIdx} falling={falling} />
        <FallingLeaf falling={falling} season={season} />
        <HangingLanterns />
        {/* сердце дерева — пасхалка */}
        <sprite position={[0, TOP + 1.6, 0.9]} scale={[1 + glow, 1 + glow, 1]}>
          <spriteMaterial map={glowTexture()} color="#ffcf8a" transparent opacity={0.45 + glow * 0.4} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
        <sprite position={[0, 8, 0]} scale={[16 + glow * 8, 16 + glow * 8, 1]}>
          <spriteMaterial map={glowTexture()} color={SEASONS[season].canopy} transparent opacity={0.08 + glow * 0.2} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
        <Particles count={hi ? 70 : 30} colors={['#ffe9a8', '#fff6d0', '#d9ffcf']} size={[3, 6]} drift={1.2} speed={0.5} opacity={0.5 + glow * 0.5} spawn={(_, o) => o.set((Math.random() - 0.5) * 12, 3 + Math.random() * 8, (Math.random() - 0.5) * 12)} />
        {!reduced && <SeasonFall season={season} quality={quality} />}
        <Rig falling={falling} reduced={reduced} setFalling={(i) => setFallTick(i)} />
      </Stage>
      <div className="world-controls">
        <button className="btn" onClick={() => setSeason((s) => (s + 1) % 4)} aria-label="Сменить время года">
          <IconSeason /> {SEASONS[season].name}
        </button>
      </div>
      <div className="hint" style={{ bottom: 'calc(124px + var(--sab))' }}>Коснись светящегося листа — он станет письмом</div>
    </div>
  );
}
