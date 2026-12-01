import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import gsap from 'gsap';
import { Stage } from '../../scenes/Stage';
import type { SceneProps } from '../../scenes/WorldView';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Particles, useDragLook, useScreenPick, glowTexture } from '../common3d';
import { FairyTree, FloatingIsland, GardenDecor, LettersDecor, MuseumDecor, StarsDecor, TreeDecor } from '../islands3d';
import { Clouds, Env, NebulaSky } from '../fx';
import { stone, wood } from '../textures';
import { rng } from '../../lib/rng';
import { DailyCard, INFINITY_ISLAND, ISLANDS, islandName, type IslandDef } from './common';
import { finalAvailable, useSave, worldProgress } from '../../lib/store';
import { go } from '../../lib/ui';
import { audio } from '../../lib/audio';
import { WORLD_META, type WorldId } from '../../types';

let ISLAND_SCALE = 0.72;
// на вертикальных экранах кольцо островов вытягивается в глубину, чтобы занимать экран по высоте
let SQUEEZE = { x: 1, z: 1 };
const islandPos = (d: IslandDef) => new THREE.Vector3(Math.cos(d.angle) * d.radius * SQUEEZE.x, d.height, Math.sin(d.angle) * d.radius * SQUEEZE.z);

interface IslandLook { seed: number; grass: string[]; rock: [string, string, string]; drips: string; vines: string; wf: number | null }
const LOOKS: Record<string, IslandLook> = {
  stars: { seed: 5, grass: ['#4e4a8a', '#7a76b8', '#b8b4e8'], rock: ['#7a6a9e', '#463b74', '#140f2e'], drips: '#D6E5FF', vines: '#9fa8e8', wf: null },
  garden: { seed: 9, grass: ['#3f7a62', '#6aa888', '#e8a8c0'], rock: ['#8a6f7e', '#5b4a7a', '#1d1636'], drips: '#F5B8D2', vines: '#8fd1a8', wf: Math.PI / 2 + 0.35 },
  museum: { seed: 14, grass: ['#557a68', '#86a890', '#d8cca8'], rock: ['#9a8090', '#5e4c76', '#1d1636'], drips: '#EBCB91', vines: '#a8c89a', wf: null },
  tree: { seed: 21, grass: ['#3f7a62', '#69a48a', '#a8d8c0'], rock: ['#8a6f7e', '#54457a', '#191232'], drips: '#B8E0D2', vines: '#8fd1a8', wf: Math.PI / 2 - 0.3 },
  letters: { seed: 27, grass: ['#4f7a5c', '#7ea47e', '#c8c090'], rock: ['#957a7a', '#5b4a72', '#1d1636'], drips: '#B8A1E3', vines: '#9cc49a', wf: Math.PI / 2 + 0.2 },
};

function Decor({ id }: { id: IslandDef['id'] }) {
  switch (id) {
    case 'stars': return <StarsDecor />;
    case 'garden': return <GardenDecor />;
    case 'museum': return <MuseumDecor />;
    case 'tree': return <TreeDecor />;
    case 'letters': return <LettersDecor />;
    default: return null;
  }
}

function Island({ def, hot, index, quality }: { def: IslandDef; hot: boolean; index: number; quality: SceneProps['quality'] }) {
  const ref = useRef<THREE.Group>(null);
  const base = useMemo(() => islandPos(def), [def]);
  const L = LOOKS[def.id];
  useFrame(({ clock }) => {
    const g = ref.current!;
    const t = clock.elapsedTime;
    g.position.set(base.x, base.y + Math.sin(t * 0.6 + index * 1.3) * 0.14, base.z);
    const s = THREE.MathUtils.lerp(g.scale.x, def.size * ISLAND_SCALE * (hot ? 1.06 : 1), 0.1);
    g.scale.setScalar(s);
    g.rotation.y = Math.sin(t * 0.12 + index) * 0.08;
  });
  return (
    <group ref={ref}>
      <FloatingIsland seed={L.seed} radius={2} depth={3.4} grass={L.grass} rockColors={L.rock} hot={hot} quality={quality} waterfall={L.wf} vines={L.vines} glowDrips={L.drips} />
      <Decor id={def.id} />
      <sprite position={[0, 0.8, 0]} scale={[hot ? 7 : 5, hot ? 7 : 5, 1]}>
        <spriteMaterial map={glowTexture()} color={WORLD_META[def.id as WorldId].accent} transparent opacity={hot ? 0.22 : 0.0} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
    </group>
  );
}

function InfinityIsland({ hot }: { hot: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const curve = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 120; i++) {
      const t = (i / 120) * Math.PI * 2;
      const d = 1 + Math.sin(t) ** 2;
      pts.push(new THREE.Vector3((1.4 * Math.cos(t)) / d, (1.4 * Math.sin(t) * Math.cos(t)) / d, 0));
    }
    return new THREE.CatmullRomCurve3(pts, true);
  }, []);
  const p = islandPos(INFINITY_ISLAND);
  useFrame(({ clock }) => {
    const g = ref.current!;
    g.position.set(p.x, p.y + Math.sin(clock.elapsedTime * 0.8) * 0.2, p.z);
    g.rotation.set(-0.45, Math.sin(clock.elapsedTime * 0.5) * 0.35, 0);
    g.scale.setScalar(THREE.MathUtils.lerp(g.scale.x, hot ? 1.25 : 1.1, 0.1));
  });
  return (
    <group ref={ref}>
      <mesh>
        <tubeGeometry args={[curve, 200, 0.09, 10, true]} />
        <meshBasicMaterial color="#ffe3b0" toneMapped={false} />
      </mesh>
      <sprite scale={[6, 6, 1]}>
        <spriteMaterial map={glowTexture()} color="#EBCB91" transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
    </group>
  );
}

/** Центральное святилище: маленький остров с кругом камней и парящей звездой-сердцем. */
function Core({ quality }: { quality: SceneProps['quality'] }) {
  const star = useRef<THREE.Group>(null);
  const ring1 = useRef<THREE.Mesh>(null);
  const ring2 = useRef<THREE.Mesh>(null);
  const orbit = useRef<THREE.Group>(null);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    star.current!.rotation.y += dt * 0.4;
    star.current!.position.y = 1.7 + Math.sin(t * 0.9) * 0.15;
    ring1.current!.rotation.z += dt * 0.25;
    ring2.current!.rotation.x += dt * 0.18;
    orbit.current!.rotation.y -= dt * 0.3;
  });
  const beam = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: { uTime: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
        fragmentShader: 'uniform float uTime; varying vec2 vUv; void main(){ float a = (1.0 - vUv.y) * (0.5 + 0.5*sin(vUv.y*20.0 - uTime*2.0)) * 0.35 + (1.0-vUv.y)*0.2; gl_FragColor = vec4(vec3(1.0,0.85,0.6)*a, a); gl_FragColor = linearToOutputTexel(vec4(pow(max(gl_FragColor.rgb, vec3(0.0)), vec3(2.2)), gl_FragColor.a)); } ',
      }),
    [],
  );
  useFrame((_, dt) => (beam.uniforms.uTime.value += dt));
  useEffect(() => () => beam.dispose(), [beam]);
  return (
    <group position={[0, -0.6, 0]}>
      <FloatingIsland seed={2} radius={1.5} depth={2.4} quality={quality} grass={['#5e5a9a', '#8f88c8', '#d6c8f0']} rockColors={['#7a6a9e', '#463b74', '#140f2e']} glowDrips="#EBCB91" />
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 1.05, 0.3, Math.sin(a) * 1.05]} rotation={[0, -a, (i % 2 ? 1 : -1) * 0.05]}>
            <boxGeometry args={[0.16, 0.6 + (i % 3) * 0.12, 0.1]} />
            <meshStandardMaterial color="#b8acd0" map={stone().map} roughness={0.9} emissive="#EBCB91" emissiveIntensity={0.08} />
          </mesh>
        );
      })}
      <mesh position={[0, 3, 0]} material={beam}>
        <cylinderGeometry args={[0.18, 0.5, 6, 24, 1, true]} />
      </mesh>
      <group ref={star} position={[0, 1.7, 0]}>
        <mesh scale={[0.32, 0.6, 0.32]}>
          <octahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color="#fff1d6" emissive="#ffd9a0" emissiveIntensity={2.2} roughness={0.2} flatShading />
        </mesh>
        <sprite scale={[4.5, 4.5, 1]}>
          <spriteMaterial map={glowTexture()} color="#EBCB91" transparent opacity={0.8} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
        <sprite scale={[11, 11, 1]}>
          <spriteMaterial map={glowTexture()} color="#B8A1E3" transparent opacity={0.3} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
        <mesh ref={ring1} rotation={[Math.PI / 2.4, 0, 0]}>
          <torusGeometry args={[0.95, 0.012, 8, 96]} />
          <meshBasicMaterial color="#EBCB91" toneMapped={false} />
        </mesh>
        <mesh ref={ring2} rotation={[0, 0, Math.PI / 3]}>
          <torusGeometry args={[1.25, 0.008, 8, 96]} />
          <meshBasicMaterial color="#D6E5FF" transparent opacity={0.7} />
        </mesh>
        <group ref={orbit}>
          {Array.from({ length: 5 }, (_, i) => (
            <mesh key={i} position={[Math.cos(i * 1.256) * 0.8, Math.sin(i * 2.1) * 0.25, Math.sin(i * 1.256) * 0.8]} scale={[0.05, 0.1, 0.05]}>
              <octahedronGeometry args={[1, 0]} />
              <meshBasicMaterial color={['#F5B8D2', '#D6E5FF', '#B8E0D2', '#EBCB91', '#B8A1E3'][i]} toneMapped={false} />
            </mesh>
          ))}
        </group>
        <pointLight color="#ffdcae" intensity={14} distance={20} decay={1.6} />
      </group>
    </group>
  );
}

/** Светящиеся мосты из досок с перилами и фонарями + лучи к центру и бегущие огоньки. */
function Bridges({ quality }: { quality: SceneProps['quality'] }) {
  const data = useMemo(() => {
    const ps = ISLANDS.map(islandPos);
    const rimR = 2 * ISLAND_SCALE * 0.82;
    const bridges: THREE.CatmullRomCurve3[] = [];
    const beams: THREE.CatmullRomCurve3[] = [];
    for (let i = 0; i < ps.length; i++) {
      const a = ps[i], b = ps[(i + 1) % ps.length];
      const dir = b.clone().sub(a).setY(0).normalize();
      const A = a.clone().addScaledVector(dir, rimR).setY(a.y + 0.06);
      const B = b.clone().addScaledVector(dir, -rimR).setY(b.y + 0.06);
      const mid = A.clone().lerp(B, 0.5);
      mid.y = Math.max(A.y, B.y) + A.distanceTo(B) * 0.12;
      bridges.push(new THREE.CatmullRomCurve3([A, A.clone().lerp(mid, 0.5).setY((A.y + mid.y) / 2 + 0.1), mid, B.clone().lerp(mid, 0.5).setY((B.y + mid.y) / 2 + 0.1), B]));
      const c = new THREE.Vector3(0, 0.3, 0);
      const m2 = a.clone().lerp(c, 0.5);
      m2.y += 0.6;
      beams.push(new THREE.CatmullRomCurve3([a.clone().setY(a.y + 0.3), m2, c]));
    }
    // доски
    const planks: THREE.Matrix4[] = [];
    const posts: THREE.Matrix4[] = [];
    const lamps: THREE.Vector3[] = [];
    const o = new THREE.Object3D();
    const P = new THREE.Vector3(), T = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const rails: THREE.BufferGeometry[] = [];
    for (const c of bridges) {
      const len = c.getLength();
      const n = Math.floor(len / 0.2);
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        c.getPointAt(t, P);
        c.getTangentAt(t, T);
        o.position.copy(P);
        o.lookAt(P.clone().add(T));
        o.rotateZ((k % 3 - 1) * 0.02);
        o.scale.set(1, 1, 1);
        o.updateMatrix();
        planks.push(o.matrix.clone());
        if (k % 6 === 0) {
          const side = new THREE.Vector3().crossVectors(T, up).normalize();
          for (const sgn of [-1, 1]) {
            const pp = P.clone().addScaledVector(side, sgn * 0.27);
            o.position.copy(pp).add(new THREE.Vector3(0, 0.14, 0));
            o.rotation.set(0, 0, 0);
            o.updateMatrix();
            posts.push(o.matrix.clone());
            if (k % 12 === 0) lamps.push(pp.clone().add(new THREE.Vector3(0, 0.32, 0)));
          }
        }
      }
      for (const sgn of [-1, 1]) {
        const pts = c.getSpacedPoints(30).map((p, i, arr) => {
          const t2 = c.getTangentAt(i / (arr.length - 1));
          const side = new THREE.Vector3().crossVectors(t2, up).normalize();
          return p.clone().addScaledVector(side, sgn * 0.27).add(new THREE.Vector3(0, 0.27, 0));
        });
        rails.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.012, 5, false));
      }
      rails.push(new THREE.TubeGeometry(c, 60, 0.02, 5, false).translate(0, -0.05, 0));
    }
    const railGeo = mergeGeometries(rails)!;
    rails.forEach((r) => r.dispose());
    const beamGeo = mergeGeometries(beams.map((b) => new THREE.TubeGeometry(b, 40, 0.01, 4, false)))!;
    return { bridges, beams, planks, posts, lamps, railGeo, beamGeo };
  }, []);
  useEffect(() => () => { data.railGeo.dispose(); data.beamGeo.dispose(); }, [data]);
  const pRef = useRef<THREE.InstancedMesh>(null);
  const postRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    data.planks.forEach((m, i) => pRef.current!.setMatrixAt(i, m));
    data.posts.forEach((m, i) => postRef.current!.setMatrixAt(i, m));
    pRef.current!.instanceMatrix.needsUpdate = true;
    postRef.current!.instanceMatrix.needsUpdate = true;
  }, [data]);
  // огоньки, бегущие по мостам и лучам
  const all = useMemo(() => [...data.bridges, ...data.beams], [data]);
  const n = quality === 'high' ? 120 : 50;
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    return g;
  }, [n]);
  const offs = useMemo(() => Array.from({ length: n }, () => Math.random()), [n]);
  useEffect(() => () => geo.dispose(), [geo]);
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }) => {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < n; i++) {
      const c = all[i % all.length];
      c.getPoint((offs[i] + clock.elapsedTime * 0.05 * (i % 2 ? 1 : -1) + 10) % 1, v);
      pos.setXYZ(i, v.x, v.y + (i % all.length < data.bridges.length ? 0.12 : 0), v.z);
    }
    pos.needsUpdate = true;
  });
  const wd = wood('light');
  return (
    <group>
      <instancedMesh ref={pRef} args={[undefined, undefined, data.planks.length]}>
        <boxGeometry args={[0.52, 0.035, 0.16]} />
        <meshStandardMaterial color="#f6ecff" map={wd.map} emissive="#c9b4f0" emissiveIntensity={0.55} roughness={0.35} />
      </instancedMesh>
      <instancedMesh ref={postRef} args={[undefined, undefined, data.posts.length]}>
        <cylinderGeometry args={[0.016, 0.02, 0.3, 6]} />
        <meshStandardMaterial color="#EBCB91" metalness={0.8} roughness={0.3} />
      </instancedMesh>
      <mesh geometry={data.railGeo}>
        <meshStandardMaterial color="#ffe2b0" emissive="#EBCB91" emissiveIntensity={1.6} toneMapped={false} />
      </mesh>
      <mesh geometry={data.beamGeo}>
        <meshBasicMaterial color="#B8A1E3" transparent opacity={0.4} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      {data.lamps.map((p, i) => (
        <sprite key={i} position={p} scale={[0.45, 0.45, 1]}>
          <spriteMaterial map={glowTexture()} color="#ffd9a0" depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
      ))}
      <points geometry={geo} frustumCulled={false}>
        <pointsMaterial map={glowTexture()} color="#fff1d6" size={0.3} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </points>
    </group>
  );
}

function Galaxy({ quality }: { quality: SceneProps['quality'] }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => (ref.current!.rotation.z += dt * 0.01));
  const count = quality === 'high' ? 3200 : 1400;
  return (
    <group position={[10, 22, -78]} rotation={[-0.35, 0.1, 0.5]} scale={0.9}>
      <group ref={ref}>
        <Particles
          count={count}
          colors={['#F5B8D2', '#B8A1E3', '#D6E5FF', '#FFF1F5', '#EBCB91']}
          size={[3, 7]}
          drift={0}
          twinkle={0.4}
          spawn={(i, o) => {
            const arm = i % 3;
            const t = Math.pow(Math.random(), 0.7);
            const a = t * 7 + (arm * Math.PI * 2) / 3 + (Math.random() - 0.5) * 0.7;
            const r = t * 26 + 1;
            o.set(Math.cos(a) * r + (Math.random() - 0.5) * 2.5, Math.sin(a) * r + (Math.random() - 0.5) * 2.5, (Math.random() - 0.5) * 1.5);
          }}
        />
      </group>
      <sprite scale={[24, 24, 1]}>
        <spriteMaterial map={glowTexture()} color="#ffe2c2" transparent opacity={0.65} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
    </group>
  );
}

/** Далёкие острова — глубина пространства. */
function DistantIslands({ quality }: { quality: SceneProps['quality'] }) {
  const list = useMemo(() => {
    const r = rng(77);
    return Array.from({ length: quality === 'high' ? 7 : 4 }, (_, i) => {
      const a = -Math.PI / 2 + (i / 7 - 0.5) * 2.6 + (r() - 0.5) * 0.3;
      const d = 30 + r() * 18;
      return { p: [Math.cos(a) * d, -2 + r() * 9, Math.sin(a) * d] as [number, number, number], s: 0.6 + r() * 0.9, seed: 40 + i };
    });
  }, [quality]);
  return (
    <>
      {list.map((it) => (
        <group key={it.seed} position={it.p} scale={it.s}>
          <FloatingIsland seed={it.seed} radius={2.2} depth={3.6} quality="medium" rockColors={['#4a3f6e', '#2a2350', '#0f0b24']} grass={['#3a4f62', '#4f6a78', '#7a7aa8']} waterfall={it.seed % 2 ? Math.PI / 2 : null} />
          {it.seed % 3 === 0 && <FairyTree seed={it.seed} height={1.8} crown="#8a6fb0" crown2="#b08ad0" glow={0.4} />}
        </group>
      ))}
    </>
  );
}

function Rig({ flyTo, labelEls, hover, setHover, defs }: {
  flyTo: React.MutableRefObject<((d: IslandDef) => void) | null>;
  labelEls: React.MutableRefObject<(HTMLButtonElement | null)[]>;
  hover: number | null;
  setHover: (i: number | null) => void;
  defs: IslandDef[];
}) {
  const { camera, size } = useThree();
  const look = useDragLook({ yaw: [-0.9, 0.9], pitch: [-0.25, 0.3], sensitivity: 0.8 });
  const target = useRef(new THREE.Vector3(0, 0.4, 0));
  const flying = useRef(false);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const positions = useMemo(() => defs.map(islandPos), [defs]);
  const aspect = size.width / size.height;
  const dist = aspect < 1 ? 22 / Math.max(0.6, aspect * 1.2) : aspect < 1.3 ? 24 : 21;

  useEffect(() => {
    flyTo.current = (d: IslandDef) => {
      flying.current = true;
      const p = islandPos(d);
      const dir = p.clone().setY(0).normalize();
      const end = p.clone().add(dir.multiplyScalar(3.2)).add(new THREE.Vector3(0, 1.6, 0));
      gsap.to(camera.position, { x: end.x, y: end.y, z: end.z, duration: 1.3, ease: 'power2.inOut' });
      gsap.to(target.current, { x: p.x, y: p.y + 0.6, z: p.z, duration: 1.3, ease: 'power2.inOut' });
    };
  }, [camera, flyTo]);

  useScreenPick({
    count: defs.length,
    radius: 70,
    getWorldPos: (i, o) => {
      o.copy(positions[i]).add(tmp.set(0, 0.6, 0));
      return true;
    },
    onPick: (i) => {
      const lab = labelEls.current[i];
      lab?.click();
    },
    onHover: setHover,
  });

  const want = useMemo(() => new THREE.Vector3(), []);
  const started = useRef(false);
  useFrame(({ clock }, dt) => {
    if (!flying.current) {
      const s = look.current;
      const yaw = s.yaw + Math.sin(clock.elapsedTime * 0.07) * 0.12;
      const pitch = s.pitch;
      want.set(Math.sin(yaw) * dist * 0.84, dist * 0.56 + pitch * 10, Math.cos(yaw) * dist * 0.84);
      if (!started.current) {
        // мягкий «пролёт» камеры при входе на карту
        started.current = true;
        camera.position.copy(want).multiplyScalar(1.35).add(new THREE.Vector3(0, 4, 0));
      }
      camera.position.lerp(want, 1 - Math.exp(-dt * 2.2));
    }
    camera.lookAt(target.current);
    // подписи островов
    const w = size.width, h = size.height;
    positions.forEach((p, i) => {
      const el = labelEls.current[i];
      if (!el) return;
      tmp.copy(p).setY(p.y - 2.0 * ISLAND_SCALE * 1.15 + Math.sin(clock.elapsedTime * 0.6 + i * 1.3) * 0.18).project(camera);
      const vis = tmp.z < 1 && !flying.current;
      el.style.transform = `translate(-50%, 0) translate(${((tmp.x + 1) / 2) * w}px, ${((1 - tmp.y) / 2) * h}px)${hover === i ? ' scale(1.08)' : ''}`;
      el.style.left = '0';
      el.style.top = '0';
      el.style.opacity = vis ? '1' : '0';
    });
  });
  return null;
}

export default function Map3D({ quality }: SceneProps) {
  const [portrait, setPortrait] = useState(window.innerHeight > window.innerWidth);
  useEffect(() => {
    const f = () => setPortrait(window.innerHeight > window.innerWidth);
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  SQUEEZE = portrait ? { x: 0.6, z: 1.45 } : { x: 1.15, z: 0.9 };
  ISLAND_SCALE = portrait ? 0.82 : 0.72;
  const data = useSave();
  const unlocked = finalAvailable(data);
  const defs = useMemo(() => (unlocked ? [...ISLANDS, INFINITY_ISLAND] : ISLANDS), [unlocked]);
  const [hover, setHover] = useState<number | null>(null);
  const labelEls = useRef<(HTMLButtonElement | null)[]>([]);
  const flyTo = useRef<((d: IslandDef) => void) | null>(null);
  const busy = useRef(false);

  const choose = (i: number) => {
    if (busy.current) return;
    busy.current = true;
    const d = defs[i];
    audio.chime('soft');
    if (data.settings.reducedMotion || !flyTo.current) go(d.id);
    else {
      flyTo.current(d);
      setTimeout(() => go(d.id), 1050);
    }
  };

  return (
    <div className="flat" data-testid="map-3d" key={portrait ? 'p' : 'l'}>
      <Stage quality={quality} label="Карта вселенной" camera={{ fov: 45, position: [0, 7, 17], far: 500 }} background="#120e2b" bloom={{ strength: 0.45, radius: 0.5, threshold: 0.92, vignette: 0.45 }}>
        <NebulaSky quality={quality} colors={['#8a6fc0', '#f0a8c8', '#5a63b9', '#ebcb91']} base={['#0b0920', '#2a2152']} milky={0.8} />
        <fog attach="fog" args={['#241c4a', 42, 120]} />
        {quality === 'high' && <Env intensity={0.45} />}
        <ambientLight color="#b8a1e3" intensity={0.45} />
        <hemisphereLight args={['#d6e5ff', '#3b2b5e', 0.45]} />
        <directionalLight position={[-8, 12, 8]} color="#ffe2c8" intensity={1.5} />
        <directionalLight position={[6, 3, -12]} color="#8fa8ff" intensity={0.9} />
        <Galaxy quality={quality} />
        <Clouds count={quality === 'high' ? 60 : 30} area={120} y={-9} yJitter={3} size={[10, 22]} opacity={0.5} light="#c9b4e8" shadow="#3b2f6e" seed={3} avoid={6} />
        <Clouds count={quality === 'high' ? 12 : 6} area={90} y={-2} yJitter={6} size={[6, 12]} opacity={0.35} light="#e8cfe8" shadow="#4a3a7e" seed={5} avoid={22} />
        <DistantIslands quality={quality} />
        <Particles count={quality === 'high' ? 1400 : 700} colors={['#FFF1F5', '#D6E5FF', '#EBCB91']} size={[0.8, 2.2]} drift={0} spawn={(_, o) => o.setFromSphericalCoords(90 + Math.random() * 60, Math.acos(Math.random() * 1.6 - 0.6), Math.random() * Math.PI * 2)} />
        <Particles count={quality === 'high' ? 220 : 100} colors={['#F5B8D2', '#EBCB91', '#B8E0D2']} size={[1.5, 3.5]} drift={0.6} spawn={(_, o) => o.set((Math.random() - 0.5) * 30, Math.random() * 8 - 3, (Math.random() - 0.5) * 30)} />
        <Core quality={quality} />
        <Bridges quality={quality} />
        {ISLANDS.map((d, i) => <Island key={d.id} def={d} index={i} hot={hover === i} quality={quality} />)}
        {unlocked && <InfinityIsland hot={hover === 5} />}
        <Rig flyTo={flyTo} labelEls={labelEls} hover={hover} setHover={setHover} defs={defs} />
      </Stage>
      <div className="fade-edge" />
      <div className="island-labels">
        {defs.map((d, i) => {
          const p = d.id === 'infinity' ? null : worldProgress(data, d.id);
          return (
            <button
              key={d.id}
              ref={(el) => (labelEls.current[i] = el)}
              className={`island-label ${hover === i ? 'hot' : ''}`}
              style={{ opacity: 0 }}
              onClick={() => choose(i)}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              data-testid={`island-${d.id}`}
            >
              <span className="n">{islandName(d.id)}</span>
              <span className="p">{p ? `${p.opened} / ${p.total}` : 'открыто'}</span>
            </button>
          );
        })}
      </div>
      <DailyCard />
    </div>
  );
}
