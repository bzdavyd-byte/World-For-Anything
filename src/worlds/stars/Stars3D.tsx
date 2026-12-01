import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import gsap from 'gsap';
import { Stage } from '../../scenes/Stage';
import type { SceneProps } from '../../scenes/WorldView';
import { CONTENT, STAR_CONSTELLATIONS } from '../../content';
import { useSave, PREFIX } from '../../lib/store';
import { useFocusRequest, useUI } from '../../lib/ui';
import { reveal, egg } from '../../lib/actions';
import { SPECIAL } from '../../content';
import { Particles, glowTexture, useDragLook, useScreenPick } from '../common3d';
import { NebulaSky } from '../fx';
import { Aurora, Galaxies, Moon3D, Mountains, RingedPlanet } from './deepspace';
import { STARS, STAR_LINKS, STAR_COUNT } from './layout';

const R = 60;
const MOON = { az: 1.15, el: 0.95 };
const MOON_POS = new THREE.Vector3(-Math.sin(MOON.az) * Math.cos(MOON.el), Math.sin(MOON.el), -Math.cos(MOON.az) * Math.cos(MOON.el)).multiplyScalar(R * 1.4);
const dirOf = (az: number, el: number, out = new THREE.Vector3()) => out.set(-Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));

const starVert = /* glsl */ `
  attribute float aSize; attribute float aOpen; attribute float aSeed; attribute float aHot;
  uniform float uTime; uniform float uPixel;
  varying float vOpen; varying float vTw; varying float vHot;
  void main(){
    vec4 mv = modelViewMatrix * vec4(position,1.0);
    gl_Position = projectionMatrix * mv;
    float tw = 0.72 + 0.28*sin(uTime*(1.0+aSeed*2.0) + aSeed*50.0);
    float s = aSize * (1.0 + aOpen*0.45 + aHot*0.9);
    gl_PointSize = s * uPixel * tw * (150.0 / -mv.z);
    vOpen = aOpen; vTw = tw; vHot = aHot;
  }`;
const starFrag = /* glsl */ `
  uniform sampler2D uTex;
  varying float vOpen; varying float vTw; varying float vHot;
  void main(){
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    vec4 t = texture2D(uTex, gl_PointCoord);
    // четыре луча
    float ray = max(0.0, 1.0 - abs(c.x)*28.0) * smoothstep(0.5, 0.0, abs(c.y)) + max(0.0, 1.0 - abs(c.y)*28.0) * smoothstep(0.5, 0.0, abs(c.x));
    vec3 white = vec3(0.92, 0.95, 1.0);
    vec3 gold = vec3(1.0, 0.80, 0.50);
    vec3 col = mix(white, gold, vOpen);
    float a = t.a + ray * (0.35 + vOpen*0.5 + vHot*0.4);
    a *= smoothstep(0.5, 0.35, d) * (0.6 + 0.4*vTw);
    gl_FragColor = vec4(col * (1.0 + vHot*0.6), a);
   gl_FragColor = linearToOutputTexel(vec4(pow(max(gl_FragColor.rgb, vec3(0.0)), vec3(2.2)), gl_FragColor.a)); }`;

function StarField({ openedIdx, hot }: { openedIdx: Set<number>; hot: React.MutableRefObject<number | null> }) {
  const { gl } = useThree();
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(STAR_COUNT * 3);
    const size = new Float32Array(STAR_COUNT);
    const seed = new Float32Array(STAR_COUNT);
    const v = new THREE.Vector3();
    STARS.forEach((s, i) => {
      dirOf(s.az, s.el, v).multiplyScalar(R);
      pos.set([v.x, v.y, v.z], i * 3);
      size[i] = 4 + s.mag * 4;
      seed[i] = Math.random();
    });
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    g.setAttribute('aOpen', new THREE.BufferAttribute(new Float32Array(STAR_COUNT), 1));
    g.setAttribute('aHot', new THREE.BufferAttribute(new Float32Array(STAR_COUNT), 1));
    return g;
  }, []);
  const target = useRef(new Float32Array(STAR_COUNT));
  useEffect(() => {
    for (let i = 0; i < STAR_COUNT; i++) target.current[i] = openedIdx.has(i) ? 1 : 0;
  }, [openedIdx]);
  useEffect(() => () => geo.dispose(), [geo]);
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uPixel: { value: gl.getPixelRatio() }, uTex: { value: glowTexture() } }), [gl]);
  useFrame((_, dt) => {
    uniforms.uTime.value += dt;
    const open = geo.attributes.aOpen as THREE.BufferAttribute;
    const h = geo.attributes.aHot as THREE.BufferAttribute;
    const oa = open.array as Float32Array;
    const ha = h.array as Float32Array;
    let dirty = false;
    for (let i = 0; i < STAR_COUNT; i++) {
      const t = target.current[i];
      if (Math.abs(oa[i] - t) > 0.001) {
        oa[i] += (t - oa[i]) * Math.min(1, dt * 2.5);
        dirty = true;
      }
      const ht = hot.current === i ? 1 : 0;
      if (Math.abs(ha[i] - ht) > 0.001) {
        ha[i] += (ht - ha[i]) * Math.min(1, dt * 8);
        dirty = true;
      }
    }
    if (dirty) {
      open.needsUpdate = true;
      h.needsUpdate = true;
    }
  });
  return (
    <points geometry={geo} frustumCulled={false}>
      <shaderMaterial uniforms={uniforms} vertexShader={starVert} fragmentShader={starFrag} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
}

function ConstellationLines({ openedIdx }: { openedIdx: Set<number> }) {
  const geo = useMemo(() => {
    const v = new THREE.Vector3();
    const pts: number[] = [];
    for (const [a, b] of STAR_LINKS) {
      if (!openedIdx.has(a) || !openedIdx.has(b)) continue;
      dirOf(STARS[a].az, STARS[a].el, v).multiplyScalar(R * 0.995);
      pts.push(v.x, v.y, v.z);
      dirOf(STARS[b].az, STARS[b].el, v).multiplyScalar(R * 0.995);
      pts.push(v.x, v.y, v.z);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, [openedIdx]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <lineSegments geometry={geo}>
      <lineBasicMaterial color="#EBCB91" transparent opacity={0.45} blending={THREE.AdditiveBlending} depthWrite={false} />
    </lineSegments>
  );
}

function ShootingStars({ reduced }: { reduced: boolean }) {
  const ref = useRef<THREE.Mesh>(null);
  const st = useRef({ t: -1, wait: 3, from: new THREE.Vector3(), to: new THREE.Vector3() });
  useFrame((_, dt) => {
    const m = ref.current!;
    const s = st.current;
    if (reduced) { m.visible = false; return; }
    if (s.t < 0) {
      s.wait -= dt;
      m.visible = false;
      if (s.wait <= 0) {
        s.t = 0;
        const az = (Math.random() - 0.5) * 2.6;
        const el = 0.5 + Math.random() * 0.6;
        dirOf(az, el, s.from).multiplyScalar(R * 0.9);
        dirOf(az + (Math.random() > 0.5 ? 0.5 : -0.5), el - 0.35, s.to).multiplyScalar(R * 0.9);
      }
      return;
    }
    s.t += dt * 0.9;
    m.visible = true;
    const p = Math.min(1, s.t);
    m.position.lerpVectors(s.from, s.to, p);
    const dir = s.to.clone().sub(s.from).normalize();
    m.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
    (m.material as THREE.MeshBasicMaterial).opacity = Math.sin(p * Math.PI) * 0.9;
    if (s.t >= 1) {
      s.t = -1;
      s.wait = 5 + Math.random() * 9;
    }
  });
  return (
    <mesh ref={ref} visible={false}>
      <planeGeometry args={[9, 0.12]} />
      <meshBasicMaterial color="#fff6e0" transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  );
}


function Rig({ reduced, openedIdx }: { reduced: boolean; openedIdx: Set<number> }) {
  const { camera, size } = useThree();
  const cam = camera as THREE.PerspectiveCamera;
  const look = useDragLook({ yaw: [-1.7, 1.7], pitch: [0.05, 1.15], sensitivity: 0.7 });
  const hot = useRef<number | null>(null);
  const zoomed = useRef(false);
  const ids = CONTENT.stars;
  const { reading } = useUI();
  const baseFov = size.width / size.height < 0.8 ? 78 : 60;
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const moonTaps = useRef(0);

  useEffect(() => {
    look.current.pitch = 0.5;
    cam.fov = baseFov;
    cam.updateProjectionMatrix();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // после закрытия текста камера плавно отдаляется
  useEffect(() => {
    if (!reading && zoomed.current) {
      zoomed.current = false;
      gsap.to(cam, { fov: baseFov, duration: reduced ? 0.01 : 1.4, ease: 'power2.inOut', onUpdate: () => cam.updateProjectionMatrix() });
    }
  }, [reading, cam, baseFov, reduced]);

  const focusStar = (i: number) => {
    const s = STARS[i];
    const L = look.current;
    L.vy = L.vp = 0;
    zoomed.current = true;
    const d = reduced ? 0.01 : 1.3;
    gsap.to(L, { yaw: s.az, pitch: Math.min(1.15, s.el), duration: d, ease: 'power2.inOut' });
    gsap.to(cam, { fov: 28, duration: d, ease: 'power2.inOut', onUpdate: () => cam.updateProjectionMatrix() });
    reveal(ids[i].id, reduced ? 0 : 1100);
  };

  useFocusRequest(PREFIX.stars, (id) => {
    const i = ids.findIndex((e) => e.id === id);
    if (i >= 0) focusStar(i);
  });

  useScreenPick({
    count: STAR_COUNT + 1,
    getWorldPos: (i, o) => {
      if (i === STAR_COUNT) {
        dirOf(MOON.az, MOON.el, o).multiplyScalar(R * 1.4);
        return true;
      }
      dirOf(STARS[i].az, STARS[i].el, o).multiplyScalar(R);
      return true;
    },
    onPick: (i) => {
      if (i === STAR_COUNT) {
        moonTaps.current++;
        if (moonTaps.current === 7) egg('moon', SPECIAL.eggs.moon);
        return;
      }
      focusStar(i);
    },
    onHover: (i) => (hot.current = i !== null && i < STAR_COUNT ? i : null),
  });

  useFrame(() => {
    camera.rotation.order = 'YXZ';
    camera.rotation.y = look.current.yaw;
    camera.rotation.x = look.current.pitch;
    const t = performance.now() / 1000;
    camera.position.set(Math.sin(t * 0.13) * 0.6, Math.sin(t * 0.17) * 0.3, Math.cos(t * 0.11) * 0.4);
    void tmp;
  });
  return (
    <>
      <StarField openedIdx={openedIdx} hot={hot} />
      <ConstellationLines openedIdx={openedIdx} />
    </>
  );
}

function ConstellationNames({ openedIdx }: { openedIdx: Set<number> }) {
  // имя созвездия появляется, когда открыта хотя бы треть его звёзд
  const items = useMemo(() => {
    const out: { name: string; p: THREE.Vector3 }[] = [];
    for (let g = 0; g < 20; g++) {
      let n = 0, az = 0, el = 0;
      for (let k = 0; k < 15; k++) {
        const i = g * 15 + k;
        az += STARS[i].az / 15;
        el += STARS[i].el / 15;
        if (openedIdx.has(i)) n++;
      }
      if (n >= 5) out.push({ name: STAR_CONSTELLATIONS[g], p: dirOf(az, el - 0.13).multiplyScalar(R * 0.98) });
    }
    return out;
  }, [openedIdx]);
  const texes = useMemo(
    () =>
      items.map(({ name }) => {
        const c = document.createElement('canvas');
        c.width = 512;
        c.height = 96;
        const g = c.getContext('2d')!;
        g.font = 'italic 500 54px "Cormorant Garamond", serif';
        g.textAlign = 'center';
        g.fillStyle = 'rgba(235,203,145,0.85)';
        g.fillText(name, 256, 66);
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace;
        return t;
      }),
    [items],
  );
  useEffect(() => () => texes.forEach((t) => t.dispose()), [texes]);
  return (
    <>
      {items.map((it, i) => (
        <sprite key={it.name} position={it.p} scale={[10, 1.9, 1]}>
          <spriteMaterial map={texes[i]} transparent opacity={0.8} depthWrite={false} />
        </sprite>
      ))}
    </>
  );
}

export default function Stars3D({ quality, reduced }: SceneProps) {
  const data = useSave();
  const openedIdx = useMemo(() => {
    const s = new Set<number>();
    CONTENT.stars.forEach((e, i) => data.opened.includes(e.id) && s.add(i));
    return s;
  }, [data.opened]);
  return (
    <div className="flat" data-testid="stars-3d">
      <Stage quality={quality} label="Мир звёзд" camera={{ fov: 60, position: [0, 0, 0], far: 500 }} background="#0b0920" bloom={{ strength: 0.9, radius: 0.7, threshold: 0.7, vignette: 0.5, warmth: 0.3 }}>
        <NebulaSky quality={quality} colors={['#9a7ad8', '#f0a0c8', '#4a5ac0', '#ebcb91']} base={['#05041a', '#100c30']} milky={1.8} intensity={1.7} />
        <Particles count={quality === 'high' ? 4200 : 1800} colors={['#FFF1F5', '#D6E5FF', '#B8A1E3', '#F5B8D2', '#ffe0b0']} size={[2.5, 8]} drift={0} twinkle={0.8} spawn={(_, o) => o.setFromSphericalCoords(150 + Math.random() * 30, Math.acos(Math.random() * 1.9 - 0.9), Math.random() * Math.PI * 2)} />
        {/* Млечный Путь — плотная звёздная пыль вдоль полосы */}
        <Particles count={quality === 'high' ? 3000 : 1200} colors={['#fff1f5', '#f5d8e8', '#d6e5ff']} size={[1.5, 4]} drift={0} twinkle={0.5} spawn={(_, o) => {
          const axis = new THREE.Vector3(0.35, 0.85, -0.4).normalize();
          const t1 = new THREE.Vector3(1, 0, 0).cross(axis).normalize();
          const t2 = axis.clone().cross(t1);
          const a = Math.random() * Math.PI * 2;
          const off = (Math.random() + Math.random() + Math.random() - 1.5) * 0.18;
          o.copy(t1).multiplyScalar(Math.cos(a)).addScaledVector(t2, Math.sin(a)).addScaledVector(axis, off).normalize().multiplyScalar(160);
        }} />
        {/* ближняя пыль — даёт параллакс и глубину */}
        <Particles count={quality === 'high' ? 260 : 100} colors={['#b8a1e3', '#f5b8d2', '#d6e5ff']} size={[2, 5]} drift={1.5} speed={0.3} opacity={0.5} spawn={(_, o) => o.setFromSphericalCoords(12 + Math.random() * 30, Math.acos(Math.random() * 1.6 - 0.6), Math.random() * Math.PI * 2)} />
        <Galaxies />
        <RingedPlanet az={-1.75} el={0.55} dist={150} />
        {quality === 'high' || quality === 'medium' ? <Aurora quality={quality} /> : null}
        <Mountains />
        <Moon3D position={MOON_POS} />
        <ShootingStars reduced={reduced} />
        <Rig reduced={reduced} openedIdx={openedIdx} />
        <ConstellationNames openedIdx={openedIdx} />
      </Stage>
      <div className="hint">Нажми на звезду · веди пальцем, чтобы осмотреть небо</div>
    </div>
  );
}
