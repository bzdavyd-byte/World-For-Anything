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

/* ───── процедурная «картина» в шейдере: у каждого экспоната своя ───── */
const paintingVert = /* glsl */ `
  attribute float aHue; attribute float aOpen; attribute float aKind;
  varying vec2 vUv; varying float vHue; varying float vOpen; varying float vKind;
  void main(){ vUv = uv; vHue = aHue; vOpen = aOpen; vKind = aKind;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.0); }`;
const paintingFrag = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv; varying float vHue; varying float vOpen; varying float vKind;
  vec3 pal(float t){ return 0.55 + 0.45*cos(6.2831*(vec3(0.95,0.75,0.85)*t + vec3(0.0,0.15,0.3))); }
  void main(){
    vec2 uv = vUv;
    vec3 col;
    if (vKind > 1.5 && vKind < 2.5) {
      // письмо: бумага со строчками и сургучной печатью
      col = vec3(0.98, 0.94, 0.88);
      float lines = step(0.92, fract(uv.y*9.0)) * step(0.15, uv.x) * step(uv.x, 0.85) * step(0.2, uv.y) * step(uv.y, 0.8);
      col -= lines * 0.18;
      float seal = smoothstep(0.1, 0.09, distance(uv, vec2(0.5, 0.16)));
      col = mix(col, vec3(0.65, 0.3, 0.38), seal);
    } else {
      // пейзаж: небо, холмы, светило
      vec3 sky = mix(pal(vHue + 0.1), pal(vHue + 0.45), uv.y);
      float hill1 = smoothstep(0.0, 0.01, 0.35 + 0.08*sin(uv.x*6.0 + vHue*20.0) - uv.y);
      float hill2 = smoothstep(0.0, 0.01, 0.22 + 0.06*sin(uv.x*9.0 + vHue*13.0) - uv.y);
      float sun = smoothstep(0.12, 0.1, distance(uv, vec2(0.3 + vHue*0.4, 0.68)));
      col = sky;
      col = mix(col, vec3(1.0, 0.95, 0.85), sun * 0.9);
      col = mix(col, pal(vHue + 0.7) * 0.55, hill1);
      col = mix(col, pal(vHue + 0.9) * 0.4, hill2);
    }
    // неоткрытые экспонаты укрыты лёгкой вуалью
    float veil = 1.0 - vOpen;
    float shimmer = 0.5 + 0.5*sin(uTime*1.2 + vHue*30.0 + uv.x*3.0);
    vec3 veilCol = mix(vec3(0.22, 0.18, 0.36), vec3(0.32, 0.27, 0.48), uv.y) + shimmer*0.04;
    col = mix(col, veilCol, veil * 0.86);
    gl_FragColor = vec4(col, 1.0);
  }`;

function Exhibits({ openedSet, hot }: { openedSet: Set<string>; hot: React.MutableRefObject<number | null> }) {
  const n = EXHIBITS.length;
  const frameGeo = useMemo(() => {
    const t = 0.07;
    const parts = [
      new THREE.BoxGeometry(1 + t * 2, t, 0.08).translate(0, 0.5 + t / 2, 0),
      new THREE.BoxGeometry(1 + t * 2, t, 0.08).translate(0, -0.5 - t / 2, 0),
      new THREE.BoxGeometry(t, 1, 0.08).translate(0.5 + t / 2, 0, 0),
      new THREE.BoxGeometry(t, 1, 0.08).translate(-0.5 - t / 2, 0, 0),
    ];
    return mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
  }, []);
  const planeGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, 1);
    g.setAttribute('aHue', new THREE.InstancedBufferAttribute(new Float32Array(EXHIBITS.map((e) => e.hue)), 1));
    g.setAttribute('aOpen', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
    g.setAttribute('aKind', new THREE.InstancedBufferAttribute(new Float32Array(EXHIBITS.map((e) => ['painting', 'portrait', 'letter', 'medallion', 'wide'].indexOf(e.kind))), 1));
    return g;
  }, [n]);
  const mat = useMemo(() => new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 } }, vertexShader: paintingVert, fragmentShader: paintingFrag }), []);
  useEffect(() => () => { frameGeo.dispose(); planeGeo.dispose(); mat.dispose(); }, [frameGeo, planeGeo, mat]);
  const frames = useRef<THREE.InstancedMesh>(null);
  const planes = useRef<THREE.InstancedMesh>(null);
  const targets = useRef(new Float32Array(n));
  useEffect(() => {
    EXHIBITS.forEach((e, i) => (targets.current[i] = openedSet.has(e.entry.id) ? 1 : 0));
  }, [openedSet]);
  useEffect(() => {
    const o = new THREE.Object3D();
    const c = new THREE.Color();
    EXHIBITS.forEach((ex, i) => {
      exhibitTransform(ex, o);
      planes.current!.setMatrixAt(i, o.matrix);
      o.position.add(new THREE.Vector3(0, 0, 0.02).applyAxisAngle(new THREE.Vector3(0, 1, 0), hallAngle(ex.hall)));
      o.updateMatrix();
      frames.current!.setMatrixAt(i, o.matrix);
      frames.current!.setColorAt(i, c.set(ex.kind === 'letter' ? '#8a6a52' : ex.kind === 'medallion' ? '#d9c3a0' : '#EBCB91'));
    });
    planes.current!.instanceMatrix.needsUpdate = true;
    frames.current!.instanceMatrix.needsUpdate = true;
    if (frames.current!.instanceColor) frames.current!.instanceColor.needsUpdate = true;
  }, []);
  useFrame((_, dt) => {
    mat.uniforms.uTime.value += dt;
    const a = planeGeo.attributes.aOpen as THREE.InstancedBufferAttribute;
    const arr = a.array as Float32Array;
    let dirty = false;
    for (let i = 0; i < n; i++) {
      const t = targets.current[i];
      if (Math.abs(arr[i] - t) > 0.002) {
        arr[i] += (t - arr[i]) * Math.min(1, dt * 1.5);
        dirty = true;
      }
    }
    if (dirty) a.needsUpdate = true;
    void hot;
  });
  return (
    <group>
      <instancedMesh ref={planes} args={[planeGeo, mat, n]} frustumCulled={false} />
      <instancedMesh ref={frames} args={[frameGeo, undefined, n]} frustumCulled={false}>
        <meshStandardMaterial metalness={0.75} roughness={0.32} />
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

function Room({ quality }: { quality: SceneProps['quality'] }) {
  const walls = useMemo(() => Array.from({ length: 6 }, (_, h) => h), []);
  return (
    <group>
      {/* пол — тёплый мрамор */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[APO * 1.2, 6]} />
        <meshStandardMaterial color="#cfc3d8" roughness={0.25} metalness={0.25} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, Math.PI / 6]} position={[0, 0.01, 0]}>
        <ringGeometry args={[2.2, 2.5, 6]} />
        <meshStandardMaterial color="#EBCB91" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, Math.PI / 6]} position={[0, 0.012, 0]}>
        <circleGeometry args={[2.2, 6]} />
        <meshStandardMaterial color="#6d4a6f" roughness={0.95} />
      </mesh>
      {/* потолок */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, WALL_H, 0]}>
        <circleGeometry args={[APO * 1.2, 6]} />
        <meshStandardMaterial color="#2a2245" roughness={1} />
      </mesh>
      {walls.map((h) => {
        const a = hallAngle(h);
        return (
          <group key={h} rotation={[0, a, 0]}>
            <mesh position={[0, WALL_H / 2, -APO]}>
              <planeGeometry args={[WALL_W, WALL_H]} />
              <meshStandardMaterial color={['#5c4f86', '#6a4f78', '#4f5c86', '#6b4c6e', '#56508a', '#6a5a7e'][h]} roughness={0.92} />
            </mesh>
            {/* панель внизу и карниз */}
            <mesh position={[0, 0.45, -APO + 0.05]}>
              <boxGeometry args={[WALL_W, 0.9, 0.08]} />
              <meshStandardMaterial color="#3b2f55" roughness={0.8} />
            </mesh>
            <mesh position={[0, 0.92, -APO + 0.08]}>
              <boxGeometry args={[WALL_W, 0.05, 0.1]} />
              <meshStandardMaterial color="#EBCB91" metalness={0.7} roughness={0.3} />
            </mesh>
            <mesh position={[0, WALL_H - 0.25, -APO + 0.1]}>
              <boxGeometry args={[WALL_W, 0.3, 0.2]} />
              <meshStandardMaterial color="#EBCB91" metalness={0.6} roughness={0.35} />
            </mesh>
            {/* колонна на углу */}
            <mesh position={[WALL_W / 2, WALL_H / 2, -APO]}>
              <cylinderGeometry args={[0.28, 0.32, WALL_H, 16]} />
              <meshStandardMaterial color="#efe6f0" roughness={0.45} />
            </mesh>
            {/* бра */}
            <sprite position={[0, 6.6, -APO + 0.4]} scale={[2.6, 2.6, 1]}>
              <spriteMaterial map={glowTexture()} color="#ffd9a0" transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} />
            </sprite>
          </group>
        );
      })}
      {/* люстра */}
      <group position={[0, WALL_H - 1.2, 0]}>
        {Array.from({ length: 8 }, (_, i) => (
          <sprite key={i} position={[Math.cos((i / 8) * Math.PI * 2) * 1.1, 0, Math.sin((i / 8) * Math.PI * 2) * 1.1]} scale={[0.9, 0.9, 1]}>
            <spriteMaterial map={glowTexture()} color="#ffe2b0" transparent depthWrite={false} blending={THREE.AdditiveBlending} />
          </sprite>
        ))}
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.1, 0.04, 8, 48]} />
          <meshStandardMaterial color="#EBCB91" metalness={0.8} roughness={0.25} />
        </mesh>
        <pointLight color="#ffd8a8" intensity={quality === 'high' ? 40 : 30} distance={18} decay={1.6} />
      </group>
      {/* скамья */}
      <mesh position={[0, 0.35, 0]}>
        <boxGeometry args={[1.6, 0.18, 0.6]} />
        <meshStandardMaterial color="#7a4f6a" roughness={0.7} />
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
      <Stage quality={quality} label="Музей воспоминаний" camera={{ fov: 56, position: [0, 3.4, 0] }} background="#1a1530">
        <ambientLight color="#f3dcc8" intensity={0.55} />
        <hemisphereLight args={['#ffe6cc', '#3b2f55', 0.55]} />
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
