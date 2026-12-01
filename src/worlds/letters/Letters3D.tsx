import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { AnimatePresence } from 'framer-motion';
import { Stage } from '../../scenes/Stage';
import type { SceneProps } from '../../scenes/WorldView';
import { CONTENT, LETTER_CATEGORIES, SPECIAL } from '../../content';
import { PREFIX, useSave } from '../../lib/store';
import { useFocusRequest } from '../../lib/ui';
import { egg, reveal } from '../../lib/actions';
import { Particles, glowTexture, useScreenPick } from '../common3d';
import { rng } from '../../lib/rng';
import { LetterDrawer, SEAL_COLORS } from './Drawer';

const DESK_Y = 1.0;
const STACKS: [number, number][] = [
  [-1.25, -1.45], [-0.42, -1.5], [0.42, -1.5], [1.25, -1.45],
  [-0.85, -0.85], [0, -0.9], [0.85, -0.85],
  [-0.45, -0.25], [0.45, -0.25],
];

function arch(w: number, h: number) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(-w / 2, h - w / 2);
  s.absarc(0, h - w / 2, w / 2, Math.PI, 0, true);
  s.lineTo(w / 2, 0);
  s.lineTo(-w / 2, 0);
  return s;
}

function WindowView() {
  const rain = useRef<THREE.ShaderMaterial>(null);
  useFrame((_, dt) => rain.current && (rain.current.uniforms.uTime.value += dt));
  const glass = useMemo(() => new THREE.ShapeGeometry(arch(2.6, 3.4), 24), []);
  const frame = useMemo(() => {
    // рама — трубка по контуру арки
    const pts = arch(2.68, 3.44).getPoints(40).map((p) => new THREE.Vector3(p.x, p.y, 0));
    const path = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 0; i < pts.length - 1; i++) path.add(new THREE.LineCurve3(pts[i], pts[i + 1]));
    return new THREE.TubeGeometry(path, 160, 0.1, 8, false);
  }, []);
  useEffect(() => () => { glass.dispose(); frame.dispose(); }, [glass, frame]);
  return (
    <group position={[0, 1.55, -3.98]}>
      {/* ночное небо за стеклом */}
      <mesh geometry={glass} position={[0, 0.1, 0.03]}>
        <shaderMaterial
          ref={rain}
          uniforms={{ uTime: { value: 0 } }}
          vertexShader="varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} "
          fragmentShader={`uniform float uTime; varying vec2 vP;
            float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)))*43758.5); }
            void main(){
              vec2 uv = vP / vec2(2.6, 3.4) + vec2(0.5, 0.0);
              vec3 c = mix(vec3(0.36,0.30,0.56), vec3(0.11,0.09,0.27), uv.y);
              // луна-серп
              float m = smoothstep(0.24, 0.23, length((uv - vec2(0.62, 0.72)) * vec2(2.6/3.4*3.4, 3.4)));
              float m2 = smoothstep(0.22, 0.21, length((uv - vec2(0.66, 0.74)) * vec2(2.6/3.4*3.4, 3.4)));
              c = mix(c, vec3(1.0, 0.97, 0.9), m * (1.0 - m2));
              c += vec3(0.5,0.55,0.8) * 0.15 * smoothstep(0.5, 0.0, length((uv - vec2(0.62,0.72))*vec2(1.0,1.3)));
              // звёзды — маленькие точки в ячейках
              vec2 sg = uv * vec2(40.0, 52.0);
              vec2 cellS = floor(sg);
              float st = step(0.975, h(cellS)) * smoothstep(0.14, 0.0, length(fract(sg) - 0.5)) * (0.6 + 0.4*sin(uTime*2.0 + h(cellS+1.0)*30.0));
              c += st * 0.9;
              // силуэты елей
              float hill = 0.12 + 0.06*sin(uv.x*14.0) + 0.05*abs(sin(uv.x*41.0));
              c = mix(c, vec3(0.10,0.08,0.2), step(uv.y, hill));
              // дождь: тонкие косые штрихи
              float rx = uv.x * 70.0 + uv.y * 4.0;
              float col = floor(rx);
              float ry = fract(uv.y * 2.5 + uTime * (1.6 + h(vec2(col, 1.0))) + h(vec2(col, 3.0)));
              float drop = step(0.55, h(vec2(col, 7.0))) * smoothstep(0.08, 0.0, abs(fract(rx) - 0.5)) * smoothstep(0.82, 1.0, ry);
              c += drop * vec3(0.7, 0.8, 1.0) * 0.4;
              gl_FragColor = vec4(c, 1.0);
            }`}
        />
      </mesh>
      <mesh geometry={frame} position={[0, 0.08, 0.08]}>
        <meshStandardMaterial color="#6b4c3a" roughness={0.8} />
      </mesh>
      <mesh position={[0, 1.8, 0.1]}>
        <boxGeometry args={[0.08, 3.4, 0.08]} />
        <meshStandardMaterial color="#6b4c3a" />
      </mesh>
      <mesh position={[0, 1.7, 0.1]}>
        <boxGeometry args={[2.6, 0.08, 0.08]} />
        <meshStandardMaterial color="#6b4c3a" />
      </mesh>
      {/* подоконник */}
      <mesh position={[0, -0.05, 0.25]}>
        <boxGeometry args={[3.2, 0.12, 0.6]} />
        <meshStandardMaterial color="#7a5640" />
      </mesh>
      <pointLight position={[0.6, 2.4, 1]} color="#9fb4ff" intensity={2.5} distance={6} />
    </group>
  );
}

/** Локи на подоконнике — пасхалка. */
const CAT_POS = new THREE.Vector3(-0.75, 1.85, -3.7);
function Cat() {
  const tail = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => tail.current && (tail.current.rotation.z = 0.6 + Math.sin(clock.elapsedTime * 1.3) * 0.25));
  const m = <meshStandardMaterial color="#1d1730" roughness={0.9} />;
  return (
    <group position={CAT_POS} rotation={[0, 0.3, 0]}>
      <mesh position={[0, 0.17, 0]} scale={[1, 0.8, 0.75]}><sphereGeometry args={[0.22, 16, 12]} />{m}</mesh>
      <mesh position={[0.02, 0.45, 0.04]}><sphereGeometry args={[0.13, 16, 12]} />{m}</mesh>
      {[-1, 1].map((sd) => (
        <mesh key={sd} position={[sd * 0.07, 0.58, 0.04]} rotation={[0, 0, -sd * 0.3]}><coneGeometry args={[0.045, 0.1, 4]} />{m}</mesh>
      ))}
      {[-1, 1].map((sd) => (
        <mesh key={sd} position={[sd * 0.045, 0.47, 0.15]}><sphereGeometry args={[0.018, 8, 6]} /><meshBasicMaterial color="#b8e0d2" /></mesh>
      ))}
      <mesh ref={tail} position={[-0.2, 0.06, 0]}><torusGeometry args={[0.16, 0.03, 6, 16, Math.PI]} />{m}</mesh>
    </group>
  );
}

function Shelves() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const books = useMemo(() => {
    const r = rng(4);
    const out: { p: [number, number, number]; s: [number, number, number]; c: string }[] = [];
    for (const side of [-1, 1])
      for (let row = 0; row < 4; row++)
        for (let k = 0; k < 11; k++) {
          const h = 0.28 + r() * 0.12;
          out.push({ p: [side * 3.85, 1.2 + row * 0.62 + h / 2, -2.9 + k * 0.17], s: [0.22, h, 0.13], c: ['#8a5a7a', '#5a6a9a', '#b07a5a', '#6a8a7a', '#9a6a8a', '#c0a070'][Math.floor(r() * 6)] });
        }
    return out;
  }, []);
  useEffect(() => {
    const o = new THREE.Object3D();
    const c = new THREE.Color();
    books.forEach((b, i) => {
      o.position.set(...b.p);
      o.scale.set(...b.s);
      o.rotation.set(0, 0, 0);
      o.updateMatrix();
      ref.current!.setMatrixAt(i, o.matrix);
      ref.current!.setColorAt(i, c.set(b.c));
    });
    ref.current!.instanceMatrix.needsUpdate = true;
    if (ref.current!.instanceColor) ref.current!.instanceColor.needsUpdate = true;
  }, [books]);
  return (
    <group>
      <instancedMesh ref={ref} args={[undefined, undefined, books.length]}>
        <boxGeometry />
        <meshStandardMaterial roughness={0.8} />
      </instancedMesh>
      {[-1, 1].map((side) =>
        [0, 1, 2, 3].map((row) => (
          <mesh key={`${side}${row}`} position={[side * 3.8, 1.17 + row * 0.62, -2.05]}>
            <boxGeometry args={[0.4, 0.05, 2.0]} />
            <meshStandardMaterial color="#4a3226" />
          </mesh>
        )),
      )}
    </group>
  );
}

function Candle({ x, z }: { x: number; z: number }) {
  const light = useRef<THREE.PointLight>(null);
  const flame = useRef<THREE.Sprite>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const f = 0.85 + Math.sin(t * 13 + x) * 0.06 + Math.sin(t * 7.3) * 0.05;
    if (light.current) light.current.intensity = 5 * f;
    if (flame.current) flame.current.scale.set(0.18, 0.32 * f, 1);
  });
  return (
    <group position={[x, DESK_Y, z]}>
      <mesh position={[0, 0.2, 0]}><cylinderGeometry args={[0.07, 0.08, 0.4, 14]} /><meshStandardMaterial color="#f6e7c8" roughness={0.6} /></mesh>
      <sprite ref={flame} position={[0, 0.5, 0]}><spriteMaterial map={glowTexture()} color="#ffcf6b" depthWrite={false} blending={THREE.AdditiveBlending} /></sprite>
      <sprite position={[0, 0.5, 0]} scale={[1.6, 1.6, 1]}><spriteMaterial map={glowTexture()} color="#ffb860" transparent opacity={0.35} depthWrite={false} blending={THREE.AdditiveBlending} /></sprite>
      <pointLight ref={light} position={[0, 0.6, 0]} color="#ffb870" intensity={5} distance={5} decay={1.6} />
    </group>
  );
}

function Stacks3D({ counts }: { counts: number[] }) {
  return (
    <group>
      {STACKS.map(([x, z], i) => (
        <group key={i} position={[x, DESK_Y + 0.02, z]} rotation={[0, (i % 3 - 1) * 0.15, 0]}>
          {Array.from({ length: Math.min(4, 1 + Math.ceil(counts[i] / 5)) }, (_, k) => (
            <mesh key={k} position={[k * 0.015, k * 0.025, -k * 0.01]} rotation={[0, (k % 2 ? 0.08 : -0.06), 0]}>
              <boxGeometry args={[0.52, 0.02, 0.34]} />
              <meshStandardMaterial color={k % 2 ? '#f3e3d3' : '#fbefe4'} roughness={0.9} />
            </mesh>
          ))}
          <mesh position={[0, 0.03 + Math.min(4, 1 + Math.ceil(counts[i] / 5)) * 0.025, 0.02]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.07, 16]} />
            <meshStandardMaterial color={SEAL_COLORS[i]} roughness={0.5} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Rig({ onOpen, setHot }: { onOpen: (i: number) => void; setHot: (i: number | null) => void }) {
  const { camera, size } = useThree();
  const aspect = size.width / size.height;
  const portrait = aspect < 0.8;
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const mouse = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const f = (e: PointerEvent) => {
      mouse.current.x = (e.clientX / window.innerWidth - 0.5) * 2;
      mouse.current.y = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener('pointermove', f);
    return () => window.removeEventListener('pointermove', f);
  }, []);
  useScreenPick({
    count: STACKS.length + 1,
    radius: portrait ? 26 : 34,
    getWorldPos: (i, o) => {
      if (i === STACKS.length) o.copy(CAT_POS).setY(CAT_POS.y + 0.3);
      else o.set(STACKS[i][0], DESK_Y + 0.08, STACKS[i][1]);
      return true;
    },
    onPick: (i) => (i === STACKS.length ? egg('cat', SPECIAL.eggs.cat) : onOpen(i)),
    onHover: setHot,
  });
  const cam = camera as THREE.PerspectiveCamera;
  useEffect(() => {
    cam.fov = portrait ? 72 : 52;
    cam.updateProjectionMatrix();
  }, [cam, portrait]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const m = mouse.current;
    camera.position.set(m.x * 0.25 + Math.sin(t * 0.2) * 0.1, (portrait ? 3.3 : 2.9) - m.y * 0.1, portrait ? 4.2 : 3.6);
    camera.lookAt(0, portrait ? 1.55 : 1.75, -1.6);
  });
  void tmp;
  return null;
}

export default function Letters3D({ quality, reduced }: SceneProps) {
  const data = useSave();
  const [cat, setCat] = useState<number | null>(null);
  const [hot, setHot] = useState<number | null>(null);
  useFocusRequest(PREFIX.letters, (id) => reveal(id));
  const counts = LETTER_CATEGORIES.map((c) => CONTENT.letters.filter((e) => e.category === c && !data.opened.includes(e.id)).length);
  return (
    <div className="flat" data-testid="letters-3d">
      <Stage quality={quality} label="Дом писем" camera={{ fov: 52, position: [0, 2.9, 3.6] }} background="#1c1630">
        <ambientLight color="#c9b2e8" intensity={0.35} />
        <hemisphereLight args={['#b8a1e3', '#2a1d22', 0.35]} />
        {/* комната */}
        <mesh position={[0, 3, -4]}>
          <planeGeometry args={[8, 6]} />
          <meshStandardMaterial color="#4a3a72" roughness={0.95} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 4, 3, 0]} rotation={[0, -s * Math.PI / 2, 0]}>
            <planeGeometry args={[8, 6]} />
            <meshStandardMaterial color="#3e3062" roughness={0.95} />
          </mesh>
        ))}
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[8, 8]} />
          <meshStandardMaterial color="#4a3226" roughness={0.85} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0.6]}>
          <circleGeometry args={[1.6, 32]} />
          <meshStandardMaterial color="#7a4f6a" roughness={1} />
        </mesh>
        <WindowView />
        <Cat />
        <Shelves />
        {/* стол */}
        <mesh position={[0, DESK_Y - 0.05, -0.85]}>
          <boxGeometry args={[3.6, 0.1, 1.6]} />
          <meshStandardMaterial color="#7a5640" roughness={0.7} />
        </mesh>
        {[[-1.65, -1.5], [1.65, -1.5], [-1.65, -0.2], [1.65, -0.2]].map(([x, z], i) => (
          <mesh key={i} position={[x, (DESK_Y - 0.1) / 2, z]}>
            <boxGeometry args={[0.12, DESK_Y - 0.1, 0.12]} />
            <meshStandardMaterial color="#5a3e2e" />
          </mesh>
        ))}
        <Candle x={-1.6} z={-1.4} />
        <Candle x={1.6} z={-1.45} />
        {/* чернильница и перо */}
        <group position={[1.55, DESK_Y, -0.35]} rotation={[0, 0, -0.35]}>
          <mesh position={[0, 0.08, 0]}><cylinderGeometry args={[0.08, 0.1, 0.16, 12]} /><meshStandardMaterial color="#2a2240" roughness={0.3} /></mesh>
          <mesh position={[0, 0.45, 0]} rotation={[0, 0, 0.1]} scale={[0.08, 0.6, 0.02]}><sphereGeometry args={[1, 10, 8]} /><meshStandardMaterial color="#e9e3f2" /></mesh>
        </group>
        <Stacks3D counts={counts} />
        {!reduced && <Particles count={quality === 'high' ? 36 : 18} colors={['#e9ff9a', '#fff6b0']} size={[3, 6]} drift={0.5} speed={0.5} spawn={(_, o) => o.set((Math.random() - 0.5) * 7, 1.2 + Math.random() * 3.5, -3.5 + Math.random() * 4)} />}
        <Rig onOpen={setCat} setHot={setHot} />
      </Stage>
      <div className="world-controls letter-rack">
        <div className="tabs" role="toolbar" aria-label="Категории писем" style={{ margin: 0, maxWidth: '100%', padding: '0 4px' }}>
          {LETTER_CATEGORIES.map((c, i) => (
            <button key={c} className="chip" aria-pressed={hot === i} onClick={() => setCat(i)} data-testid={`stack-${i}`} style={{ background: hot === i ? 'rgba(235,203,145,.14)' : 'rgba(16,13,36,.6)', backdropFilter: 'blur(8px)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 9, height: 9, borderRadius: 9, background: SEAL_COLORS[i], flex: 'none' }} />
              {c}
              <span style={{ color: 'var(--ink-faint)' }}>{counts[i] || '✓'}</span>
            </button>
          ))}
        </div>
      </div>
      <AnimatePresence>{cat !== null && <LetterDrawer key="d" cat={LETTER_CATEGORIES[cat]} index={cat} onClose={() => setCat(null)} />}</AnimatePresence>
      <div className="hint" style={{ bottom: 'calc(124px + var(--sab))' }}>{hot !== null ? LETTER_CATEGORIES[hot] : 'Выбери стопку писем на столе'}</div>
    </div>
  );
}
