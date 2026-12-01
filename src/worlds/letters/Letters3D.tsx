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
import { Particles, useScreenPick } from '../common3d';
import { LetterDrawer, SEAL_COLORS } from './Drawer';
import { Env } from '../fx';
import { Bookcases, Candle, Curtains, DESK_Y, Desk, DeskProps, Moonbeam, OilLamp, RainGlass, Room, Stacks } from './room';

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
             gl_FragColor = linearToOutputTexel(vec4(pow(max(gl_FragColor.rgb, vec3(0.0)), vec3(2.2)), gl_FragColor.a)); }`}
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
      <Stage quality={quality} label="Дом писем" camera={{ fov: 52, position: [0, 2.9, 3.6] }} background="#1c1630" bloom={{ strength: 0.4, radius: 0.5, threshold: 0.92, vignette: 0.55, warmth: 0.9 }}>
        <Env intensity={0.35} />
        <ambientLight color="#c9b2e8" intensity={0.22} />
        <hemisphereLight args={['#b8a1e3', '#2a1d22', 0.28]} />
        <Room />
        <WindowView />
        <RainGlass />
        <Curtains />
        <Moonbeam quality={quality} />
        <Cat />
        <Bookcases quality={quality} />
        <Desk />
        <DeskProps />
        <Candle x={-1.6} z={-1.4} />
        <Candle x={-1.42} z={-1.55} h={0.3} />
        <OilLamp x={1.55} z={-1.35} />
        <Stacks stacks={STACKS} counts={counts} colors={SEAL_COLORS} />
        {!reduced && <Particles count={quality === 'high' ? 24 : 12} colors={['#ffe2a0', '#fff6d0']} size={[1.2, 2.4]} drift={0.5} speed={0.5} spawn={(_, o) => o.set((Math.random() - 0.5) * 7, 1.2 + Math.random() * 3.5, -3.5 + Math.random() * 4)} />}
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
