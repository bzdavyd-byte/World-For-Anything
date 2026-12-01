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
import { Nebula, Particles, SkyDome, glowTexture, useDragLook, useScreenPick } from '../common3d';
import { useRockGeometry } from '../islands3d';
import { IconSeason } from '../../ui/icons';
import { SEASONS, TREE, currentSeason } from './layout';

const S = 1.25; // масштаб дерева
const TOP = 0.2; // высота поверхности острова

function Trunk() {
  const geo = useMemo(() => {
    const parts = TREE.branches.map((b) => {
      const a = new THREE.Vector3(...b.a).multiplyScalar(S);
      const c = new THREE.Vector3(...b.b).multiplyScalar(S);
      const len = a.distanceTo(c);
      const g = new THREE.CylinderGeometry(b.r1 * S, b.r0 * S, len * 1.04, b.depth < 2 ? 9 : 6, 1);
      g.translate(0, len / 2, 0);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), c.clone().sub(a).normalize());
      g.applyQuaternion(q);
      g.translate(a.x, a.y, a.z);
      return g.toNonIndexed();
    });
    const m = mergeGeometries(parts)!;
    m.computeVertexNormals();
    return m;
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} position={[0, TOP, 0]}>
      <meshStandardMaterial color="#5c4466" roughness={0.85} emissive="#3a2448" emissiveIntensity={0.25} flatShading />
    </mesh>
  );
}

function Canopy({ season, glow }: { season: number; glow: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => new THREE.IcosahedronGeometry(1, 1), []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.8, flatShading: true, transparent: true, opacity: 0.72, depthWrite: false }), []);
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  useEffect(() => {
    const o = new THREE.Object3D();
    TREE.canopy.forEach((c, i) => {
      o.position.set(c.p[0] * S, c.p[1] * S + TOP, c.p[2] * S);
      o.scale.setScalar(c.s * S * (season === 3 ? 0.45 : 0.62));
      o.rotation.set(i, i * 2, 0);
      o.updateMatrix();
      ref.current!.setMatrixAt(i, o.matrix);
    });
    ref.current!.instanceMatrix.needsUpdate = true;
  }, [season]);
  useFrame(() => {
    const target = new THREE.Color(SEASONS[season].canopy);
    mat.color.lerp(target, 0.05);
    mat.emissive.copy(mat.color);
    mat.emissiveIntensity = 0.04 + glow * 0.2;
  });
  return <instancedMesh ref={ref} args={[geo, mat, TREE.canopy.length]} frustumCulled={false} />;
}

/** 200 интерактивных листьев одним draw call. */
function Leaves({ season, openedIdx, falling }: { season: number; openedIdx: Set<number>; falling: React.MutableRefObject<{ i: number; t: number } | null> }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(0.16, 0.12, 0, 0.36);
    shape.quadraticCurveTo(-0.16, 0.12, 0, 0);
    const g = new THREE.ShapeGeometry(shape, 6);
    return g;
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);
  const o = useMemo(() => new THREE.Object3D(), []);
  const col = useMemo(() => new THREE.Color(), []);
  useEffect(() => {
    TREE.leaves.forEach((_, i) => {
      const opened = openedIdx.has(i);
      col.set(opened ? '#fff0b0' : SEASONS[season].leaf[i % 4]);
      ref.current!.setColorAt(i, col);
    });
    if (ref.current!.instanceColor) ref.current!.instanceColor.needsUpdate = true;
  }, [season, openedIdx, col]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    TREE.leaves.forEach((l, i) => {
      const sway = Math.sin(t * 1.3 + i * 0.7) * 0.15;
      o.position.set(l.p[0] * S, l.p[1] * S + TOP, l.p[2] * S);
      o.rotation.set(l.tilt + sway, l.rot, sway * 0.6);
      let sc = l.s * 2.3;
      if (falling.current?.i === i && clock.elapsedTime - falling.current.t < 2.2) sc = 0.0001; // лист сейчас падает
      o.scale.setScalar(sc);
      o.updateMatrix();
      ref.current!.setMatrixAt(i, o.matrix);
    });
    ref.current!.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[geo, undefined, 200]} frustumCulled={false}>
      <meshStandardMaterial side={THREE.DoubleSide} roughness={0.6} emissive="#ffe2a8" emissiveIntensity={0.18} />
    </instancedMesh>
  );
}

/** Сорванный лист: падает по спирали и превращается в маленький конверт. */
function FallingLeaf({ falling, season }: { falling: React.MutableRefObject<{ i: number; t: number } | null>; season: number }) {
  const leaf = useRef<THREE.Mesh>(null);
  const env = useRef<THREE.Mesh>(null);
  const geo = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(0.16, 0.12, 0, 0.36);
    shape.quadraticCurveTo(-0.16, 0.12, 0, 0);
    return new THREE.ShapeGeometry(shape, 6);
  }, []);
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
    const p = Math.min(1, k);
    const x = l.p[0] * S + Math.sin(p * 9) * 0.5 * (1 - p);
    const y = l.p[1] * S + TOP - p * (l.p[1] * S - 1.4);
    const z = l.p[2] * S + 1.2 * p + Math.cos(p * 9) * 0.3 * (1 - p);
    L.position.set(x, y, z);
    L.rotation.set(Math.sin(p * 12) * 1.2, p * 6, Math.cos(p * 10));
    L.scale.setScalar(1.6 * (1 - Math.max(0, (p - 0.7) / 0.3)));
    L.visible = p < 1;
    E.visible = p > 0.7;
    E.position.set(x, y + 0.2, z);
    E.rotation.set(0, 0, 0);
    E.scale.setScalar(Math.min(1, (p - 0.7) / 0.3) * 0.9 + Math.max(0, k - 1) * 0.4);
    (L.material as THREE.MeshStandardMaterial).color.set(SEASONS[season].leaf[f.i % 4]);
  });
  return (
    <group>
      <mesh ref={leaf} geometry={geo} visible={false}>
        <meshStandardMaterial side={THREE.DoubleSide} emissive="#ffe2a8" emissiveIntensity={0.4} />
      </mesh>
      <mesh ref={env} visible={false}>
        <planeGeometry args={[0.7, 0.46]} />
        <meshBasicMaterial color="#fff4e6" side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function Island({ glow }: { glow: number }) {
  const rock = useRockGeometry(91, 4.2, 6.5);
  const water = useRef<THREE.ShaderMaterial>(null);
  const flowers = useMemo(
    () =>
      Array.from({ length: 40 }, (_, i) => {
        const a = i * 2.4, d = 1.4 + (i % 7) * 0.38;
        return { p: [Math.cos(a) * d, TOP + 0.08, Math.sin(a) * d] as [number, number, number], c: ['#F5B8D2', '#FFF1F5', '#B8A1E3', '#EBCB91'][i % 4] };
      }),
    [],
  );
  useFrame((_, dt) => water.current && (water.current.uniforms.uTime.value += dt));
  return (
    <group>
      <mesh geometry={rock}>
        <meshStandardMaterial vertexColors flatShading roughness={0.95} emissive="#2a1d4a" emissiveIntensity={0.3} />
      </mesh>
      <mesh position={[0, 0.08, 0]}>
        <cylinderGeometry args={[4.25, 4.15, 0.24, 28]} />
        <meshStandardMaterial color="#6f9f8c" roughness={1} emissive="#2f5a4a" emissiveIntensity={0.2 + glow * 0.3} />
      </mesh>
      {flowers.map((f, i) => (
        <mesh key={i} position={f.p} scale={0.09}>
          <icosahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color={f.c} emissive={f.c} emissiveIntensity={0.5 + glow * 0.5} />
        </mesh>
      ))}
      {/* водопад */}
      <mesh position={[2.6, -2.2, 3.05]} rotation={[0, 0.7, 0]}>
        <planeGeometry args={[0.8, 4.8, 1, 12]} />
        <shaderMaterial
          ref={water}
          transparent
          depthWrite={false}
          uniforms={{ uTime: { value: 0 } }}
          vertexShader="varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} "
          fragmentShader={`uniform float uTime; varying vec2 vUv;
            void main(){ float s = fract(vUv.y*3.0 + uTime*1.4 + sin(vUv.x*20.0)*0.08);
              float a = smoothstep(0.0, 0.15, vUv.x) * smoothstep(1.0, 0.85, vUv.x) * (0.45 + 0.4*s) * smoothstep(0.0, 0.3, vUv.y);
              gl_FragColor = vec4(mix(vec3(0.55,0.75,1.0), vec3(0.95,0.98,1.0), s), a); }`}
        />
      </mesh>
      <sprite position={[2.6, -4.6, 3.1]} scale={[3, 2, 1]}>
        <spriteMaterial map={glowTexture()} color="#bcd6ff" transparent opacity={0.5} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
    </group>
  );
}

function SeasonFall({ season, quality }: { season: number; quality: SceneProps['quality'] }) {
  const kind = SEASONS[season].fall;
  const count = quality === 'high' ? 160 : 70;
  const colors = kind === 'snow' ? ['#ffffff', '#e8f1ff'] : kind === 'petal' ? ['#ffd3e2', '#f9c3d6'] : kind === 'leaf' ? ['#f0c987', '#e8906a'] : ['#ffe9a8', '#fff6d0'];
  return (
    <Particles
      key={kind}
      count={count}
      colors={colors}
      size={kind === 'firefly' ? [3, 6] : [2, 4]}
      drift={kind === 'firefly' ? 0.8 : 1.4}
      speed={kind === 'snow' ? 0.5 : 0.8}
      spawn={(_, o) => o.set((Math.random() - 0.5) * 14, Math.random() * 9 - 1, (Math.random() - 0.5) * 14)}
    />
  );
}

function Rig({ openedIdx, falling, reduced, setFalling }: { openedIdx: Set<number>; falling: React.MutableRefObject<{ i: number; t: number } | null>; reduced: boolean; setFalling: (i: number) => void }) {
  const { camera, size, clock } = useThree();
  const look = useDragLook({ yaw: [-Math.PI * 3, Math.PI * 3], pitch: [-0.2, 0.25], sensitivity: 0.9 });
  const aspect = size.width / size.height;
  const dist = aspect < 0.8 ? 30 : 21;
  const zoom = useRef({ k: 0 });
  const ids = CONTENT.tree;
  const v = useMemo(() => new THREE.Vector3(), []);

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
        o.set(0, TOP + 1.3, 0.45);
        return true;
      }
      const l = TREE.leaves[i];
      o.set(l.p[0] * S, l.p[1] * S + TOP, l.p[2] * S);
      return true;
    },
    onPick: (i) => (i === 200 ? egg('leaf', SPECIAL.eggs.leaf) : pick(i)),
  });
  useFrame((_, dt) => {
    look.current.yaw += dt * 0.03;
    const s = look.current;
    const d = dist - zoom.current.k * 5;
    camera.position.set(Math.sin(s.yaw) * d, 5.5 + s.pitch * 10, Math.cos(s.yaw) * d);
    camera.lookAt(v.set(0, aspect < 0.8 ? 4.6 : 5.2, 0));
  });
  void openedIdx;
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
  return (
    <div className="flat" data-testid="tree-3d">
      <Stage quality={quality} label="Дерево благодарности" camera={{ fov: 50, position: [0, 5, 14] }} background="#1c1640">
        <SkyDome top="#120e2e" mid="#4a3a7e" bottom="#8a6fae" radius={150} />
        <ambientLight color="#d9c6f2" intensity={0.5 + glow * 0.4} />
        <hemisphereLight args={['#ffd9e8', '#2a2246', 0.6]} />
        <directionalLight position={[6, 12, 8]} color="#fff1e0" intensity={1.1} />
        <pointLight position={[0, 6, 2]} color="#ffd9a0" intensity={8 + glow * 30} distance={14} decay={1.4} />
        <Particles count={quality === 'high' ? 900 : 400} colors={['#FFF1F5', '#D6E5FF', '#EBCB91']} size={[2, 5]} drift={0} spawn={(_, o) => o.setFromSphericalCoords(90 + Math.random() * 30, Math.acos(Math.random() * 1.4 - 0.4), Math.random() * Math.PI * 2)} />
        <Nebula position={[-40, 20, -60]} scale={70} color="#F5B8D2" seed={4} opacity={0.4} />
        <Nebula position={[40, 10, -50]} scale={60} color="#B8A1E3" seed={12} opacity={0.5} />
        <group position={[0, 0, 0]}>
          <Island glow={glow} />
          <Trunk />
          <Canopy season={season} glow={glow} />
          <Leaves season={season} openedIdx={openedIdx} falling={falling} />
          <FallingLeaf falling={falling} season={season} />
          <sprite position={[0, TOP + 1.3, 0.45]} scale={[0.7 + glow, 0.7 + glow, 1]}>
            <spriteMaterial map={glowTexture()} color="#ffcf8a" transparent opacity={0.45 + glow * 0.4} depthWrite={false} blending={THREE.AdditiveBlending} />
          </sprite>
          <sprite position={[0, 5.5, 0]} scale={[10 + glow * 8, 10 + glow * 8, 1]}>
            <spriteMaterial map={glowTexture()} color={SEASONS[season].canopy} transparent opacity={0.12 + glow * 0.25} depthWrite={false} blending={THREE.AdditiveBlending} />
          </sprite>
        </group>
        {/* далёкие острова */}
        {[[-14, 2, -16, 0.5], [16, -1, -20, 0.6], [-10, -4, -26, 0.4]].map(([x, y, z, s], i) => (
          <group key={i} position={[x, y, z]} scale={s}>
            <Island glow={0.2} />
          </group>
        ))}
        {!reduced && <SeasonFall season={season} quality={quality} />}
        <Rig openedIdx={openedIdx} falling={falling} reduced={reduced} setFalling={(i) => setFallTick(i)} />
      </Stage>
      <div className="world-controls">
        <button className="btn" onClick={() => setSeason((s) => (s + 1) % 4)} aria-label="Сменить время года">
          <IconSeason /> {SEASONS[season].name}
        </button>
      </div>
      <div className="hint" style={{ bottom: 'calc(124px + var(--sab))' }}>Коснись листа — он станет письмом</div>
    </div>
  );
}
