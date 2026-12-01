import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import gsap from 'gsap';
import { Stage } from '../../scenes/Stage';
import type { SceneProps } from '../../scenes/WorldView';
import { Nebula, Particles, SkyDome, useDragLook, useScreenPick, glowTexture } from '../common3d';
import { GardenDecor, IslandBase, LettersDecor, MuseumDecor, StarsDecor, TreeDecor } from '../islands3d';
import { DailyCard, INFINITY_ISLAND, ISLANDS, islandName, type IslandDef } from './common';
import { finalAvailable, useSave, worldProgress } from '../../lib/store';
import { go } from '../../lib/ui';
import { audio } from '../../lib/audio';
import { WORLD_META, type WorldId } from '../../types';

let ISLAND_SCALE = 0.72;
// на вертикальных экранах кольцо островов вытягивается в глубину, чтобы занимать экран по высоте
let SQUEEZE = { x: 1, z: 1 };
const islandPos = (d: IslandDef) => new THREE.Vector3(Math.cos(d.angle) * d.radius * SQUEEZE.x, d.height, Math.sin(d.angle) * d.radius * SQUEEZE.z);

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

function Island({ def, hot, index }: { def: IslandDef; hot: boolean; index: number }) {
  const ref = useRef<THREE.Group>(null);
  const base = useMemo(() => islandPos(def), [def]);
  const grass = def.id === 'garden' ? '#8fc7a4' : def.id === 'tree' ? '#7fb59c' : def.id === 'stars' ? '#8a86c4' : def.id === 'museum' ? '#a8b9a2' : '#93b49a';
  useFrame(({ clock }) => {
    const g = ref.current!;
    const t = clock.elapsedTime;
    g.position.set(base.x, base.y + Math.sin(t * 0.6 + index * 1.3) * 0.18, base.z);
    const s = THREE.MathUtils.lerp(g.scale.x, def.size * ISLAND_SCALE * (hot ? 1.07 : 1), 0.12);
    g.scale.setScalar(s);
    g.rotation.y = Math.sin(t * 0.15 + index) * 0.12;
  });
  return (
    <group ref={ref}>
      <IslandBase seed={index * 17 + 3} hot={hot} grass={grass} />
      <Decor id={def.id} />
      {hot && (
        <sprite position={[0, 0.6, 0]} scale={[5, 5, 1]}>
          <spriteMaterial map={glowTexture()} color={def.id === 'infinity' ? '#EBCB91' : WORLD_META[def.id as WorldId].accent} transparent opacity={0.35} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
      )}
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
        <meshBasicMaterial color="#ffe3b0" />
      </mesh>
      <sprite scale={[6, 6, 1]}>
        <spriteMaterial map={glowTexture()} color="#EBCB91" transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
    </group>
  );
}

function Core() {
  const ring1 = useRef<THREE.Mesh>(null);
  const ring2 = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => {
    ring1.current!.rotation.z += dt * 0.25;
    ring2.current!.rotation.x += dt * 0.18;
  });
  return (
    <group position={[0, 0.6, 0]}>
      <mesh>
        <sphereGeometry args={[0.7, 32, 24]} />
        <meshBasicMaterial color="#fff6ea" />
      </mesh>
      <sprite scale={[7, 7, 1]}>
        <spriteMaterial map={glowTexture()} color="#EBCB91" transparent opacity={0.75} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <sprite scale={[14, 14, 1]}>
        <spriteMaterial map={glowTexture()} color="#B8A1E3" transparent opacity={0.35} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <mesh ref={ring1} rotation={[Math.PI / 2.4, 0, 0]}>
        <torusGeometry args={[1.25, 0.015, 8, 96]} />
        <meshBasicMaterial color="#EBCB91" transparent opacity={0.7} />
      </mesh>
      <mesh ref={ring2} rotation={[0, 0, Math.PI / 3]}>
        <torusGeometry args={[1.6, 0.01, 8, 96]} />
        <meshBasicMaterial color="#D6E5FF" transparent opacity={0.5} />
      </mesh>
      <pointLight color="#ffdcae" intensity={18} distance={22} decay={1.6} />
    </group>
  );
}

/** Светящиеся мосты между островами + огоньки, бегущие по ним. */
function Paths({ quality }: { quality: SceneProps['quality'] }) {
  const curves = useMemo(() => {
    const list: THREE.CatmullRomCurve3[] = [];
    const ps = ISLANDS.map(islandPos);
    for (let i = 0; i < ps.length; i++) {
      const a = ps[i], b = ps[(i + 1) % ps.length];
      const mid = a.clone().add(b).multiplyScalar(0.5);
      mid.multiplyScalar(1.08);
      mid.y += 0.9;
      list.push(new THREE.CatmullRomCurve3([a.clone().setY(a.y + 0.15), mid, b.clone().setY(b.y + 0.15)]));
      const c = new THREE.Vector3(0, 0.6, 0);
      const m2 = a.clone().lerp(c, 0.5);
      m2.y += 0.4;
      list.push(new THREE.CatmullRomCurve3([a.clone().setY(a.y + 0.15), m2, c]));
    }
    return list;
  }, []);
  const n = quality === 'high' ? 90 : 45;
  const pts = useRef<THREE.Points>(null);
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
      const c = curves[i % curves.length];
      c.getPoint((offs[i] + clock.elapsedTime * 0.06 * (i % 2 ? 1 : -1) + 10) % 1, v);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    pos.needsUpdate = true;
  });
  return (
    <group>
      {curves.map((c, i) => (
        <mesh key={i}>
          <tubeGeometry args={[c, 40, i % 2 ? 0.012 : 0.028, 6, false]} />
          <meshBasicMaterial color={i % 2 ? '#B8A1E3' : '#EBCB91'} transparent opacity={i % 2 ? 0.3 : 0.55} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      ))}
      <points ref={pts} geometry={geo} frustumCulled={false}>
        <pointsMaterial map={glowTexture()} color="#fff1d6" size={0.28} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </points>
    </group>
  );
}

function Galaxy({ quality }: { quality: SceneProps['quality'] }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => (ref.current!.rotation.z += dt * 0.01));
  const count = quality === 'high' ? 2600 : 1200;
  return (
    <group position={[4, -34, -52]} rotation={[-0.6, 0, 0.5]} scale={0.75}>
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
      <sprite scale={[22, 22, 1]}>
        <spriteMaterial map={glowTexture()} color="#ffe2c2" transparent opacity={0.6} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
    </group>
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

  useFrame(({ clock }) => {
    if (!flying.current) {
      const s = look.current;
      const yaw = s.yaw + Math.sin(clock.elapsedTime * 0.07) * 0.12;
      const pitch = s.pitch;
      camera.position.set(Math.sin(yaw) * dist * 0.84, dist * 0.56 + pitch * 10, Math.cos(yaw) * dist * 0.84);
    }
    camera.lookAt(target.current);
    // подписи островов
    const w = size.width, h = size.height;
    positions.forEach((p, i) => {
      const el = labelEls.current[i];
      if (!el) return;
      tmp.copy(p).setY(p.y - 1.0 + Math.sin(clock.elapsedTime * 0.6 + i * 1.3) * 0.18).project(camera);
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
      <Stage quality={quality} label="Карта вселенной" camera={{ fov: 45, position: [0, 7, 17] }} background="#120e2b">
        <SkyDome top="#0d0a22" mid="#2a2152" bottom="#3b2b5e" />
        <ambientLight color="#b8a1e3" intensity={0.55} />
        <hemisphereLight args={['#d6e5ff', '#3b2b5e', 0.6]} />
        <directionalLight position={[-6, 10, 6]} color="#ffe9d6" intensity={1.1} />
        <Galaxy quality={quality} />
        <Particles count={quality === 'high' ? 1400 : 700} colors={['#FFF1F5', '#D6E5FF', '#EBCB91']} size={[0.8, 2.2]} drift={0} spawn={(_, o) => o.setFromSphericalCoords(90 + Math.random() * 60, Math.acos(Math.random() * 1.6 - 0.6), Math.random() * Math.PI * 2)} />
        <Particles count={quality === 'high' ? 220 : 100} colors={['#F5B8D2', '#EBCB91', '#B8E0D2']} size={[1.5, 3.5]} drift={0.6} spawn={(_, o) => o.set((Math.random() - 0.5) * 30, Math.random() * 8 - 3, (Math.random() - 0.5) * 30)} />
        <Nebula position={[-34, -30, -40]} scale={60} color="#B8A1E3" seed={3} opacity={0.6} />
        <Nebula position={[36, -24, -30]} scale={50} color="#F5B8D2" seed={7} opacity={0.45} />
        <Nebula position={[0, -40, 10]} scale={80} color="#6f5fb0" seed={9} opacity={0.5} />
        <Core />
        <Paths quality={quality} />
        {ISLANDS.map((d, i) => <Island key={d.id} def={d} index={i} hot={hover === i} />)}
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
