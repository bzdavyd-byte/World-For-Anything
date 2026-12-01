import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import gsap from 'gsap';
import { Stage } from '../../scenes/Stage';
import type { SceneProps } from '../../scenes/WorldView';
import { SPECIAL } from '../../content';
import { PREFIX, store, useSave, worldProgress } from '../../lib/store';
import { ui, useFocusRequest } from '../../lib/ui';
import { egg, reveal } from '../../lib/actions';
import { Particles, SkyDome, glowTexture, useDragLook, useScreenPick } from '../common3d';
import { rng } from '../../lib/rng';
import { IconEye } from '../../ui/icons';
import { POND, canPlant, flowerColor, makeFlower, nextGardenEntry, randomFreeSpot } from './layout';
import type { GardenFlower } from '../../types';

const R = 11; // радиус поляны в мире
const GROW = 1.7; // секунд от ростка до цветка

/* ───── геометрии цветов (один раз) ───── */
function buildFlowerGeos() {
  const rose = (() => {
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 3; i++) {
      const g = new THREE.SphereGeometry(0.16 - i * 0.035, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.62);
      g.rotateY(i * 0.9);
      g.translate(0, i * 0.03, 0);
      parts.push(g.toNonIndexed());
    }
    return mergeGeometries(parts)!;
  })();
  const tulip = (() => {
    const pts = [new THREE.Vector2(0, 0), new THREE.Vector2(0.09, 0.03), new THREE.Vector2(0.13, 0.12), new THREE.Vector2(0.11, 0.24), new THREE.Vector2(0.08, 0.3)];
    return new THREE.LatheGeometry(pts, 7).toNonIndexed();
  })();
  const daisy = (() => {
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 12; i++) {
      const p = new THREE.BoxGeometry(0.15, 0.012, 0.045);
      p.translate(0.1, 0, 0);
      p.rotateY((i / 12) * Math.PI * 2);
      parts.push(p.toNonIndexed());
    }
    const c = new THREE.SphereGeometry(0.05, 8, 6);
    c.scale(1, 0.5, 1);
    parts.push(c.toNonIndexed());
    return mergeGeometries(parts)!;
  })();
  const lily = (() => {
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 6; i++) {
      const p = new THREE.ConeGeometry(0.045, 0.24, 4);
      p.translate(0, 0.12, 0);
      p.rotateZ(-0.9);
      p.rotateY((i / 6) * Math.PI * 2);
      parts.push(p.toNonIndexed());
    }
    return mergeGeometries(parts)!;
  })();
  const sakura = (() => {
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 5; i++) {
      const p = new THREE.CircleGeometry(0.075, 8);
      p.rotateX(-Math.PI / 2 + 0.35);
      p.translate(0, 0, 0.08);
      p.rotateY((i / 5) * Math.PI * 2);
      parts.push(p.toNonIndexed());
    }
    const c = new THREE.SphereGeometry(0.03, 6, 4);
    parts.push(c.toNonIndexed());
    return mergeGeometries(parts)!;
  })();
  [rose, tulip, daisy, lily, sakura].forEach((g) => g.computeVertexNormals());
  return [rose, tulip, daisy, lily, sakura];
}

/* ───── трава: тысячи травинок одним draw call, ветер в вершинном шейдере ───── */
function Grass({ count, life }: { count: number; life: number }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { uTime: { value: 0 }, uLife: { value: life } },
        vertexShader: /* glsl */ `
          uniform float uTime; varying float vH; varying float vShade;
          void main(){
            vec4 wp = instanceMatrix * vec4(position, 1.0);
            float h = position.y / 0.45;
            float w = sin(uTime*1.6 + wp.x*0.45 + wp.z*0.35) * 0.12 + sin(uTime*3.1 + wp.x*1.7) * 0.03;
            wp.x += w * h * h;
            wp.z += w * 0.6 * h * h;
            vH = h; vShade = fract(sin(dot(wp.xz, vec2(12.9898,78.233))) * 43758.5453);
            gl_Position = projectionMatrix * modelViewMatrix * wp;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uLife; varying float vH; varying float vShade;
          void main(){
            vec3 base = vec3(0.10, 0.17, 0.20);
            vec3 tipDull = vec3(0.42, 0.55, 0.55);
            vec3 tipLive = mix(vec3(0.62, 0.86, 0.74), vec3(0.85, 0.80, 0.95), vShade*0.35);
            vec3 tip = mix(tipDull, tipLive, uLife);
            gl_FragColor = vec4(mix(base, tip, vH) * (0.85 + vShade*0.3), 1.0);
          }`,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.07, 0.45, 1, 3);
    g.translate(0, 0.225, 0);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      pos.setX(i, pos.getX(i) * (1 - y / 0.6)); // сужение к кончику
    }
    return g;
  }, []);
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const m = ref.current!;
    const r = rng(5);
    const o = new THREE.Object3D();
    let n = 0;
    while (n < count) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * R * 1.05;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if ((x / R - POND.x) ** 2 + (z / R - POND.z) ** 2 < POND.r * POND.r) continue;
      o.position.set(x, 0, z);
      o.rotation.set(0, r() * Math.PI, (r() - 0.5) * 0.3);
      o.scale.setScalar(0.6 + r() * 0.9);
      o.updateMatrix();
      m.setMatrixAt(n++, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  }, [count]);
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  useFrame((_, dt) => {
    mat.uniforms.uTime.value += dt;
    mat.uniforms.uLife.value += (life - mat.uniforms.uLife.value) * Math.min(1, dt);
  });
  return <instancedMesh ref={ref} args={[geo, mat, count]} frustumCulled={false} />;
}

/* ───── выращенные цветы ───── */
function Flowers({ flowers, born }: { flowers: GardenFlower[]; born: React.MutableRefObject<Map<string, number>> }) {
  const geos = useMemo(buildFlowerGeos, []);
  const stemGeo = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.016, 0.022, 1, 5);
    g.translate(0, 0.5, 0);
    return g;
  }, []);
  const leafGeo = useMemo(() => {
    const g = new THREE.SphereGeometry(0.07, 6, 4);
    g.scale(1, 0.25, 0.45);
    g.translate(0.07, 0, 0);
    return g;
  }, []);
  useEffect(() => () => { geos.forEach((g) => g.dispose()); stemGeo.dispose(); leafGeo.dispose(); }, [geos, stemGeo, leafGeo]);
  const heads = useRef<(THREE.InstancedMesh | null)[]>([]);
  const stems = useRef<THREE.InstancedMesh>(null);
  const leaves = useRef<THREE.InstancedMesh>(null);
  const o = useMemo(() => new THREE.Object3D(), []);
  const col = useMemo(() => new THREE.Color(), []);

  useEffect(() => {
    // цвета экземпляров
    const counters = [0, 0, 0, 0, 0];
    for (const f of flowers) {
      const m = heads.current[f.kind];
      if (!m) continue;
      m.setColorAt(counters[f.kind]++, col.set(flowerColor(f.kind, f.hue)));
    }
    heads.current.forEach((m) => m && m.instanceColor && (m.instanceColor.needsUpdate = true));
  }, [flowers, col]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const now = performance.now() / 1000;
    const counters = [0, 0, 0, 0, 0];
    flowers.forEach((f, i) => {
      const b = born.current.get(f.id);
      const g = b === undefined ? 1 : Math.min(1, (now - b) / GROW);
      const stemH = 0.62 + f.hue * 0.4 + (f.kind === 4 ? 0.12 : 0);
      const grow = g < 0.55 ? g / 0.55 : 1; // сначала стебель
      const bloom = g < 0.45 ? 0 : (g - 0.45) / 0.55; // потом бутон раскрывается
      const sway = Math.sin(t * 1.4 + f.x * 9 + f.z * 7) * 0.06;
      const x = f.x * R, z = f.z * R;
      o.position.set(x, 0, z);
      o.rotation.set(0, f.hue * 6.28, sway);
      o.scale.set(1, stemH * grow + 0.0001, 1);
      o.updateMatrix();
      stems.current!.setMatrixAt(i, o.matrix);
      o.position.set(x, stemH * grow * 0.35, z);
      o.scale.setScalar(Math.max(0.0001, grow) * 1.8);
      o.updateMatrix();
      leaves.current!.setMatrixAt(i, o.matrix);
      const m = heads.current[f.kind]!;
      const e = bloom < 1 ? 1 - Math.pow(1 - bloom, 3) * (1 + 1.6 * bloom) : 1; // лёгкое «пружинное» раскрытие
      o.position.set(x + Math.sin(sway) * stemH * -1, stemH * grow, z);
      o.rotation.set(sway * 0.5, f.hue * 6.28 + t * 0.05, sway);
      o.scale.setScalar(Math.max(0.0001, e) * 1.75);
      o.updateMatrix();
      m.setMatrixAt(counters[f.kind]++, o.matrix);
    });
    heads.current.forEach((m, k) => {
      if (!m) return;
      m.count = counters[k];
      m.instanceMatrix.needsUpdate = true;
    });
    stems.current!.count = flowers.length;
    leaves.current!.count = flowers.length;
    stems.current!.instanceMatrix.needsUpdate = true;
    leaves.current!.instanceMatrix.needsUpdate = true;
  });
  return (
    <group>
      <instancedMesh ref={stems} args={[stemGeo, undefined, 200]} frustumCulled={false}>
        <meshStandardMaterial color="#4f8a6e" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={leaves} args={[leafGeo, undefined, 200]} frustumCulled={false}>
        <meshStandardMaterial color="#6fae8a" roughness={0.9} />
      </instancedMesh>
      {geos.map((g, k) => (
        <instancedMesh key={k} ref={(el) => (heads.current[k] = el)} args={[g, undefined, 200]} frustumCulled={false}>
          <meshStandardMaterial roughness={0.6} emissive="#ffffff" emissiveIntensity={0.08} side={THREE.DoubleSide} flatShading={k === 0} />
        </instancedMesh>
      ))}
    </group>
  );
}

function Pond() {
  const mat = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(({ clock }) => mat.current && (mat.current.emissiveIntensity = 0.25 + Math.sin(clock.elapsedTime * 0.8) * 0.05));
  return (
    <group position={[POND.x * R, 0.02, POND.z * R]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[POND.r * R, 40]} />
        <meshStandardMaterial ref={mat} color="#3f5f8f" emissive="#6f8fd0" emissiveIntensity={0.25} roughness={0.08} metalness={0.6} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]}>
        <ringGeometry args={[POND.r * R, POND.r * R + 0.25, 40]} />
        <meshStandardMaterial color="#5b5170" roughness={1} />
      </mesh>
      {[[0.6, 0.4], [-0.7, -0.3], [0.2, -0.9]].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.01, z]} rotation={[-Math.PI / 2, 0, i]}>
          <circleGeometry args={[0.28, 12, 0, Math.PI * 1.8]} />
          <meshStandardMaterial color="#7fb59c" />
        </mesh>
      ))}
      <sprite position={[0.5, 0.18, 0.3]} scale={[1.1, 1.1, 1]}>
        <spriteMaterial map={glowTexture()} color="#F5B8D2" transparent opacity={0.6} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
    </group>
  );
}

function Trees() {
  const trees = useMemo(() => {
    const r = rng(17);
    return Array.from({ length: 11 }, (_, i) => {
      const a = (i / 11) * Math.PI * 2 + r() * 0.3;
      const d = R * (1.18 + r() * 0.35);
      return { x: Math.cos(a) * d, z: Math.sin(a) * d, s: 0.9 + r() * 0.8, c: ['#f2a7c3', '#f6c3d7', '#d996c8', '#b8a1e3'][i % 4] };
    });
  }, []);
  return (
    <group>
      {trees.map((t, i) => (
        <group key={i} position={[t.x, 0, t.z]} scale={t.s}>
          <mesh position={[0, 1.1, 0]}>
            <cylinderGeometry args={[0.12, 0.22, 2.2, 6]} />
            <meshStandardMaterial color="#4a3a55" flatShading />
          </mesh>
          {[[0, 2.6, 0, 1.2], [0.7, 2.2, 0.3, 0.8], [-0.6, 2.3, -0.2, 0.85], [0.1, 3.2, 0.2, 0.75]].map(([x, y, z, s], k) => (
            <mesh key={k} position={[x, y, z]} scale={s}>
              <icosahedronGeometry args={[1, 0]} />
              <meshStandardMaterial color={t.c} emissive={t.c} emissiveIntensity={0.18} flatShading />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function Lanterns() {
  const spots = [[0.55, -0.55], [-0.75, -0.35], [0.7, 0.5]];
  return (
    <group>
      {spots.map(([x, z], i) => (
        <group key={i} position={[x * R, 0, z * R]}>
          <mesh position={[0, 0.9, 0]}>
            <cylinderGeometry args={[0.04, 0.05, 1.8, 6]} />
            <meshStandardMaterial color="#2e2540" />
          </mesh>
          <mesh position={[0, 1.85, 0]}>
            <boxGeometry args={[0.22, 0.28, 0.22]} />
            <meshBasicMaterial color="#ffd9a0" />
          </mesh>
          <sprite position={[0, 1.85, 0]} scale={[2.4, 2.4, 1]}>
            <spriteMaterial map={glowTexture()} color="#ffcf8a" transparent opacity={0.6} depthWrite={false} blending={THREE.AdditiveBlending} />
          </sprite>
          <pointLight position={[0, 1.85, 0]} color="#ffc98a" intensity={6} distance={6} decay={1.5} />
        </group>
      ))}
    </group>
  );
}

/** Падающие лепестки: позиция по Y зациклена в шейдере. */
function Petals({ count }: { count: number }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: { value: 0 }, uTex: { value: glowTexture() } },
        vertexShader: /* glsl */ `
          attribute float aSeed; uniform float uTime; varying float vSeed;
          void main(){
            vec3 p = position;
            float fall = mod(p.y - uTime*(0.35+aSeed*0.3), 7.0);
            p.y = fall;
            p.x += sin(uTime*0.8 + aSeed*30.0) * 0.8 + uTime*0.15;
            p.x = mod(p.x + 14.0, 28.0) - 14.0;
            p.z += cos(uTime*0.6 + aSeed*20.0) * 0.6;
            vec4 mv = modelViewMatrix * vec4(p,1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = min(12.0, (6.0 + aSeed*6.0) * (16.0 / -mv.z));
            vSeed = aSeed;
          }`,
        fragmentShader: /* glsl */ `
          varying float vSeed;
          void main(){
            vec2 c = gl_PointCoord - 0.5;
            float a = c.x*c.x*4.0 + c.y*c.y*9.0;
            if (a > 0.25) discard;
            gl_FragColor = vec4(mix(vec3(1.0,0.78,0.86), vec3(1.0,0.93,0.96), vSeed), 0.9);
          }`,
      }),
    [],
  );
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(count * 3);
    const s = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      p.set([(Math.random() - 0.5) * 28, Math.random() * 7, (Math.random() - 0.5) * 24], i * 3);
      s[i] = Math.random();
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(s, 1));
    return g;
  }, [count]);
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  useFrame((_, dt) => (mat.uniforms.uTime.value += dt));
  return <points geometry={geo} material={mat} frustumCulled={false} />;
}

function Butterfly({ seed }: { seed: number }) {
  const ref = useRef<THREE.Group>(null);
  const l = useRef<THREE.Mesh>(null);
  const r = useRef<THREE.Mesh>(null);
  const c = ['#b8a1e3', '#f5b8d2', '#EBCB91', '#D6E5FF'][seed % 4];
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 0.35 + seed * 10;
    const g = ref.current!;
    g.position.set(Math.sin(t * 0.7) * 6 + Math.sin(t * 1.9) * 1.5, 1.2 + Math.sin(t * 2.3) * 0.5, Math.cos(t * 0.5) * 5);
    g.rotation.y = Math.atan2(Math.cos(t * 0.7) * 0.7, -Math.sin(t * 0.5) * 0.5);
    const f = Math.sin(clock.elapsedTime * 14 + seed) * 0.9;
    l.current!.rotation.z = f;
    r.current!.rotation.z = -f;
  });
  return (
    <group ref={ref} scale={0.5}>
      {[l, r].map((ref2, i) => (
        <mesh key={i} ref={ref2}>
          <circleGeometry args={[0.3, 6, i ? Math.PI / 2 : -Math.PI / 2, Math.PI]} />
          <meshBasicMaterial color={c} side={THREE.DoubleSide} transparent opacity={0.9} />
        </mesh>
      ))}
    </group>
  );
}

/** Золотой светлячок — пасхалка. */
const goldPos = new THREE.Vector3();
function GoldFirefly() {
  const ref = useRef<THREE.Sprite>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 0.25;
    goldPos.set(Math.sin(t * 1.3) * 7, 1.4 + Math.sin(t * 3) * 0.6, Math.cos(t) * 6 - 1);
    ref.current!.position.copy(goldPos);
    ref.current!.scale.setScalar(0.9 + Math.sin(clock.elapsedTime * 5) * 0.25);
  });
  return (
    <sprite ref={ref}>
      <spriteMaterial map={glowTexture()} color="#ffd36b" transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </sprite>
  );
}

function Rig({ flowers, born, tour, reduced }: { flowers: GardenFlower[]; born: React.MutableRefObject<Map<string, number>>; tour: boolean; reduced: boolean }) {
  const { camera, size } = useThree();
  const look = useDragLook({ yaw: [-Math.PI * 4, Math.PI * 4], pitch: [-0.15, 0.35], sensitivity: 0.9 });
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), []);
  const ray = useMemo(() => new THREE.Raycaster(), []);
  const hit = useMemo(() => new THREE.Vector3(), []);
  const target = useRef(new THREE.Vector3(0, 0.4, 0));
  const dist = size.width / size.height < 0.8 ? 19 : 14.5;

  const plant = (x: number, z: number, preferId?: string) => {
    const fl = store.get().garden;
    if (fl.length >= 200) return ui.toast('В саду уже растут все 200 цветов');
    if (!canPlant(x, z, fl)) return;
    const id = nextGardenEntry(preferId);
    if (!id) return;
    born.current.set(id, performance.now() / 1000);
    reveal(id, reduced ? 200 : GROW * 1000 + 150);
    store.plantFlower(makeFlower(id, x, z));
    if (!reduced) gsap.to(target.current, { x: x * R * 0.5, z: z * R * 0.5, duration: 1.4, ease: 'power2.inOut' });
  };

  useFocusRequest(PREFIX.garden, (id) => {
    const existing = store.get().garden.find((f) => f.id === id);
    if (existing) return reveal(id);
    const spot = randomFreeSpot(store.get().garden);
    if (spot) plant(spot.x, spot.z, id);
  });

  useScreenPick({
    count: flowers.length + 1,
    radius: 22,
    getWorldPos: (i, o) => {
      if (i === flowers.length) {
        o.copy(goldPos);
        return true;
      }
      const f = flowers[i];
      o.set(f.x * R, 0.5, f.z * R);
      return true;
    },
    onPick: (i) => {
      if (i === flowers.length) return egg('firefly', SPECIAL.eggs.firefly);
      reveal(flowers[i].id);
    },
    onMiss: (ndc) => {
      ray.setFromCamera(ndc, camera);
      if (!ray.ray.intersectPlane(plane, hit)) return;
      const x = hit.x / R, z = hit.z / R;
      if (x * x + z * z > 0.88 * 0.88) return;
      if (!canPlant(x, z, store.get().garden)) {
        if ((x - POND.x) ** 2 + (z - POND.z) ** 2 < (POND.r + 0.05) ** 2) ui.toast('Цветам больше нравится сухая земля');
        return;
      }
      plant(x, z);
    },
  });

  useFrame((_, dt) => {
    if (tour) look.current.yaw += dt * 0.12;
    const s = look.current;
    const d = tour ? dist * 0.8 : dist;
    camera.position.set(target.current.x + Math.sin(s.yaw) * d, 5.2 + s.pitch * 12 + (tour ? -1.6 : 0), target.current.z + Math.cos(s.yaw) * d);
    camera.lookAt(target.current);
  });
  return null;
}

export default function Garden3D({ quality, reduced }: SceneProps) {
  const data = useSave();
  const flowers = data.garden;
  const born = useRef(new Map<string, number>());
  const [tour, setTour] = useState(false);
  const p = worldProgress(data, 'garden');
  const life = Math.min(1, 0.25 + (p.opened / p.total) * 0.75);
  const butterflies = 2 + Math.floor((p.opened / p.total) * 6);
  const hi = quality === 'high';
  return (
    <div className="flat" data-testid="garden-3d">
      <Stage quality={quality} label="Сад нежности" camera={{ fov: 50, position: [0, 6, 14] }} background="#2b2350">
        <SkyDome top="#1b1640" mid="#7a5f9e" bottom="#f0b7c9" radius={120} />
        <fog attach="fog" args={['#6f5a96', 16, 60]} />
        <ambientLight color="#d9c6f2" intensity={0.55 + life * 0.35} />
        <hemisphereLight args={['#ffd9e8', '#2a2246', 0.7]} />
        <directionalLight position={[-8, 12, -6]} color="#fff1e0" intensity={1.1} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
          <circleGeometry args={[R * 2.4, 48]} />
          <meshStandardMaterial color="#2c3a46" roughness={1} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[R * 1.08, 48]} />
          <meshStandardMaterial color="#35544f" roughness={1} />
        </mesh>
        <Grass count={hi ? 9000 : 3500} life={life} />
        <Pond />
        <Trees />
        <Lanterns />
        <Flowers flowers={flowers} born={born} />
        {!reduced && <Petals count={hi ? 260 : 110} />}
        <Particles count={hi ? 90 : 45} colors={['#ffe9a8', '#fff6d0', '#d9ffcf']} size={[3, 6]} drift={0.9} speed={0.6} opacity={0.4 + life * 0.6} spawn={(_, o) => o.set((Math.random() - 0.5) * 22, 0.3 + Math.random() * 2.6, (Math.random() - 0.5) * 20)} />
        {Array.from({ length: reduced ? 0 : butterflies }, (_, i) => <Butterfly key={i} seed={i} />)}
        <GoldFirefly />
        <sprite position={[-14, 16, -40]} scale={[5, 5, 1]}>
          <spriteMaterial map={glowTexture()} color="#fff4e6" transparent depthWrite={false} fog={false} />
        </sprite>
        <Rig flowers={flowers} born={born} tour={tour} reduced={reduced} />
      </Stage>
      <div className="world-controls">
        <button className={`btn ${tour ? 'on' : ''}`} onClick={() => setTour((t) => !t)} aria-pressed={tour}>
          <IconEye /> {tour ? 'Остановить прогулку' : 'Осмотреть сад'}
        </button>
      </div>
      <div className="hint" style={{ bottom: 'calc(124px + var(--sab))' }}>
        {flowers.length === 0 ? 'Коснись травы, чтобы посадить первый цветок' : `Коснись свободного места — вырастет цветок · ${flowers.length} из 200`}
      </div>
    </div>
  );
}
