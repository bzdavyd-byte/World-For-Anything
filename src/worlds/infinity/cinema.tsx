/* Кинематографический финал: ленты бесконечности, портал, гиперпрыжок, зеркальная вода, лотосы. */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { glowTexture } from '../common3d';
import { FloatingIsland, FairyTree } from '../islands3d';
import type { Quality } from '../../types';

export interface Story { stars: number; gather: number; ribbons: number; portal: number; fly: number; space: number }

export const lemniscate = (t: number, s: number, out = new THREE.Vector3()) => {
  const d = 1 + Math.sin(t) ** 2;
  return out.set((s * Math.cos(t)) / d, (s * Math.sin(t) * Math.cos(t)) / d, 0);
};

/** Светящиеся ленты ∞ с бегущими импульсами света. */
export function Ribbons({ st, scale = 7, position = [0, 0, 0] as [number, number, number], always = false }: { st: Story; scale?: number; position?: [number, number, number]; always?: boolean }) {
  const strands = useMemo(
    () =>
      [0, 1, 2, 3].map((k) => {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 200; i++) {
          const t = (i / 200) * Math.PI * 2;
          const p = lemniscate(t, scale * (1 + (k - 1.5) * 0.025));
          p.z = Math.sin(t * 2 + k * 1.6) * 0.35 * (k % 2 ? 1 : -1);
          p.y += Math.sin(t * 3 + k) * 0.08;
          pts.push(p);
        }
        return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 400, (k === 0 ? 0.07 : 0.03) * Math.max(1, scale / 9), 8, true);
      }),
    [scale],
  );
  useEffect(() => () => strands.forEach((g) => g.dispose()), [strands]);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uA: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
        fragmentShader: `uniform float uTime; uniform float uA; varying vec2 vUv;
          void main(){
            float pulse = pow(0.5 + 0.5*sin(vUv.x * 6.2831 * 4.0 - uTime * 3.0), 8.0);
            float base = 0.55 + 0.45 * sin(vUv.x * 6.2831 * 2.0 + uTime);
            vec3 gold = vec3(1.0, 0.82, 0.5), rose = vec3(1.0, 0.6, 0.8), lav = vec3(0.72, 0.6, 1.0);
            vec3 c = mix(mix(gold, rose, 0.5 + 0.5*sin(vUv.x*12.0 + uTime*0.5)), lav, 0.25);
            float a = uA * (0.3 * base + pulse * 0.8);
            gl_FragColor = vec4(c * (0.8 + pulse * 1.2) * a, a);
          }`,
      }),
    [],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }, dt) => {
    mat.uniforms.uTime.value += dt;
    mat.uniforms.uA.value = always ? 1 : st.ribbons;
    if (g.current) g.current.rotation.y = Math.sin(clock.elapsedTime * 0.25) * 0.18;
  });
  return (
    <group ref={g} position={position}>
      {strands.map((geo, i) => (
        <mesh key={i} geometry={geo} material={mat} />
      ))}
    </group>
  );
}

/** Портал: вихрь в полярных координатах, кольца-руны и лучи света. */
export function Portal({ st }: { st: Story }) {
  const vortex = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { uTime: { value: 0 }, uA: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
        fragmentShader: `uniform float uTime; uniform float uA; varying vec2 vUv;
          float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
          float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
          void main(){
            vec2 c = vUv - 0.5; float r = length(c) * 2.0; float a = atan(c.y, c.x);
            float sw = a + r * 4.0 - uTime * 0.9;
            float arms = n(vec2(sw * 2.0, r * 6.0 - uTime)) * 0.6 + n(vec2(sw * 5.0, r * 12.0)) * 0.4;
            float core = smoothstep(0.35, 0.0, r);
            float rim = smoothstep(0.12, 0.0, abs(r - 0.92));
            float mask = smoothstep(1.0, 0.85, r);
            vec3 col = mix(vec3(0.55, 0.4, 0.95), vec3(1.0, 0.7, 0.85), arms);
            col = mix(col, vec3(1.0, 0.92, 0.75), core);
            float alpha = (arms * 0.55 + core * 1.2 + rim * 0.8) * mask * uA;
            gl_FragColor = vec4(col * alpha * 1.4, alpha);
          }`,
      }),
    [],
  );
  const runes = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { uTime: { value: 0 }, uA: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
        fragmentShader: `uniform float uTime; uniform float uA; varying vec2 vUv;
          void main(){
            float seg = step(0.35, fract(vUv.x * 48.0)) * step(fract(vUv.x * 48.0), 0.85);
            float dots = step(0.9, fract(vUv.x * 96.0 + 0.5));
            float a = (seg * 0.7 + dots) * uA * smoothstep(0.0, 0.3, vUv.y) * smoothstep(1.0, 0.7, vUv.y);
            gl_FragColor = vec4(vec3(1.0, 0.85, 0.55) * a * 1.5, a);
          }`,
      }),
    [],
  );
  const rays = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { uA: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
        fragmentShader: 'uniform float uA; varying vec2 vUv; void main(){ float a = smoothstep(1.0, 0.0, vUv.y) * smoothstep(0.5, 0.0, abs(vUv.x - 0.5)) * 0.18 * uA; gl_FragColor = vec4(vec3(1.0, 0.88, 0.7) * a, a);} ',
      }),
    [],
  );
  useEffect(() => () => { vortex.dispose(); runes.dispose(); rays.dispose(); }, [vortex, runes, rays]);
  const ringGeo = useMemo(() => new THREE.RingGeometry(3.4, 3.75, 128, 1), []);
  const ringGeo2 = useMemo(() => new THREE.RingGeometry(4.0, 4.15, 128, 1), []);
  useEffect(() => {
    // UV вдоль окружности, чтобы руны шли по кругу
    for (const g of [ringGeo, ringGeo2]) {
      const p = g.attributes.position as THREE.BufferAttribute, uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const a = Math.atan2(p.getY(i), p.getX(i));
        const r = Math.hypot(p.getX(i), p.getY(i));
        uv.setXY(i, (a / (Math.PI * 2) + 1) % 1, (r - (g === ringGeo ? 3.4 : 4.0)) / (g === ringGeo ? 0.35 : 0.15));
      }
    }
    return () => { ringGeo.dispose(); ringGeo2.dispose(); };
  }, [ringGeo, ringGeo2]);
  const r1 = useRef<THREE.Mesh>(null), r2 = useRef<THREE.Mesh>(null), rg = useRef<THREE.Group>(null), grp = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    const a = st.portal;
    vortex.uniforms.uTime.value += dt;
    runes.uniforms.uTime.value += dt;
    vortex.uniforms.uA.value = a;
    runes.uniforms.uA.value = a;
    rays.uniforms.uA.value = a * (1 - st.space * 0.8);
    r1.current!.rotation.z += dt * 0.25;
    r2.current!.rotation.z -= dt * 0.15;
    rg.current!.rotation.z += dt * 0.05;
    grp.current!.scale.setScalar(Math.max(0.001, a));
    grp.current!.visible = a > 0.005;
  });
  return (
    <group ref={grp} position={[0, 0, -2]}>
      <mesh material={vortex}>
        <circleGeometry args={[3.6, 96]} />
      </mesh>
      <mesh ref={r1} geometry={ringGeo} material={runes} />
      <mesh ref={r2} geometry={ringGeo2} material={runes} />
      <group ref={rg}>
        {Array.from({ length: 12 }, (_, i) => (
          <mesh key={i} material={rays} rotation={[0, 0, (i / 12) * Math.PI * 2]} position={[0, 0, -0.1]}>
            <planeGeometry args={[1.2 + (i % 3) * 0.6, 22]} />
          </mesh>
        ))}
      </group>
      <sprite scale={[16, 16, 1]}>
        <spriteMaterial map={glowTexture()} color="#EBCB91" transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
    </group>
  );
}

/** Звёзды, растягивающиеся в линии во время пролёта сквозь портал. */
export function Warp({ st, quality }: { st: Story; quality: Quality }) {
  const n = quality === 'high' ? 1400 : 600;
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 6), end = new Float32Array(n * 2), col = new Float32Array(n * 6);
    const pal = [new THREE.Color('#fff1f5'), new THREE.Color('#ebcb91'), new THREE.Color('#b8a1e3'), new THREE.Color('#f5b8d2')];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = 2 + Math.pow(Math.random(), 0.6) * 40;
      const x = Math.cos(a) * r, y = Math.sin(a) * r, z = 20 - Math.random() * 180;
      pos.set([x, y, z, x, y, z], i * 6);
      end.set([0, 1], i * 2);
      const c = pal[i % 4];
      col.set([c.r, c.g, c.b, c.r, c.g, c.b], i * 6);
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  }, [n]);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
        uniforms: { uStretch: { value: 0 }, uA: { value: 0 } },
        vertexShader: 'attribute float aEnd; uniform float uStretch; varying vec3 vC; varying float vE; void main(){ vC = color; vE = aEnd; vec3 p = position; p.z += aEnd * (0.3 + uStretch * 9.0); gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.0);} ',
        fragmentShader: 'uniform float uA; varying vec3 vC; varying float vE; void main(){ float a = uA * mix(1.0, 0.0, vE); gl_FragColor = vec4(vC * a, a);} ',
      }),
    [],
  );
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  const prev = useRef(0);
  useFrame((_, dt) => {
    const v = Math.abs(st.fly - prev.current) / Math.max(dt, 1e-3);
    prev.current = st.fly;
    mat.uniforms.uStretch.value += (Math.min(1, v * 2.2) - mat.uniforms.uStretch.value) * 0.15;
    mat.uniforms.uA.value = 0.25 + st.stars * 0.6;
  });
  return <lineSegments geometry={geo} material={mat} frustumCulled={false} />;
}

/** Зеркальная вода с отражением неба, сияющей дорожкой и рябью. */
export function MirrorWater() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: { uTime: { value: 0 } },
        vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
        fragmentShader: `uniform float uTime; varying vec3 vW;
          float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
          float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
          void main(){
            vec2 p = vW.xz;
            float w = n(p * 0.35 + vec2(0.0, uTime * 0.3)) * 0.6 + n(p * 1.3 - uTime * 0.4) * 0.4;
            float far = smoothstep(-20.0, -160.0, vW.z);
            vec3 col = mix(vec3(0.03, 0.02, 0.1), vec3(0.2, 0.12, 0.32), far);
            // сияющая дорожка к символу бесконечности
            float path = smoothstep(2.6 + far * 6.0, 0.0, abs(vW.x + (w - 0.5) * 1.5));
            col += vec3(1.0, 0.78, 0.5) * path * (0.35 + 0.65 * pow(w, 3.0)) * (0.4 + far);
            // отражённые звёзды
            float st = step(0.996, h(floor(p * 2.0))) * (0.4 + 0.6 * w);
            col += st * vec3(0.9, 0.85, 1.0);
            col += vec3(0.6, 0.45, 0.9) * pow(w, 6.0) * 0.4;
            float edge = smoothstep(-230.0, -160.0, vW.z) * 0.0 + 1.0;
            gl_FragColor = vec4(col, edge);
          }`,
      }),
    [],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame((_, dt) => (mat.uniforms.uTime.value += dt));
  return (
    <mesh material={mat} rotation={[-Math.PI / 2, 0, 0]} position={[0, -3, -110]}>
      <planeGeometry args={[260, 220, 1, 1]} />
    </mesh>
  );
}

/** Плавающие светящиеся лотосы. */
export function Lotuses({ quality }: { quality: Quality }) {
  const n = quality === 'high' ? 60 : 26;
  const geo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    for (let ring = 0; ring < 2; ring++)
      for (let i = 0; i < 8; i++) {
        const p = new THREE.SphereGeometry(0.5, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2);
        p.scale(0.42, 1.2 - ring * 0.2, 1);
        p.rotateX(-0.9 + ring * 0.45);
        p.translate(0, 0, 0.32 - ring * 0.12);
        p.rotateY((i / 8) * Math.PI * 2 + ring * 0.4);
        parts.push(p.toNonIndexed());
      }
    const pad = new THREE.CircleGeometry(1.0, 16, 0, Math.PI * 1.85).rotateX(-Math.PI / 2).translate(0, -0.05, 0);
    parts.push(pad.toNonIndexed());
    const g = mergeGeometries(parts.map((p) => { p.deleteAttribute('uv'); return p; }))!;
    return g;
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);
  const ref = useRef<THREE.InstancedMesh>(null);
  const list = useMemo(
    () =>
      Array.from({ length: n }, (_, i) => {
        const z = -18 - Math.random() * 120;
        const side = i % 2 ? 1 : -1;
        return { x: side * (4 + Math.random() * (10 + (-z) * 0.25)), z, s: 0.7 + Math.random() * 0.8, ph: Math.random() * 6 };
      }),
    [n],
  );
  useEffect(() => {
    const c = new THREE.Color();
    list.forEach((_, i) => ref.current!.setColorAt(i, c.set(['#ffc6dc', '#fff1f5', '#e0c8ff', '#ffe0b0'][i % 4])));
    ref.current!.instanceColor!.needsUpdate = true;
  }, [list]);
  const o = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }) => {
    list.forEach((l, i) => {
      o.position.set(l.x, -2.85 + Math.sin(clock.elapsedTime * 0.8 + l.ph) * 0.05, l.z);
      o.rotation.set(0, l.ph + clock.elapsedTime * 0.05, 0);
      o.scale.setScalar(l.s);
      o.updateMatrix();
      ref.current!.setMatrixAt(i, o.matrix);
    });
    ref.current!.instanceMatrix.needsUpdate = true;
  });
  return (
    <group>
      <instancedMesh ref={ref} args={[geo, undefined, n]} frustumCulled={false}>
        <meshStandardMaterial emissive="#ff9fc8" emissiveIntensity={1.1} roughness={0.5} side={THREE.DoubleSide} />
      </instancedMesh>
      {list.filter((_, i) => i % 2 === 0).map((l, i) => (
        <sprite key={i} position={[l.x, -2.3, l.z]} scale={[3 * l.s, 3 * l.s, 1]}>
          <spriteMaterial map={glowTexture()} color="#ffb6d8" transparent opacity={0.35} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
      ))}
    </group>
  );
}

/** Далёкий мир за порталом: острова с водопадами по сторонам, гигантский символ ∞. */
export function Beyond({ st, quality }: { st: Story; quality: Quality }) {
  const g = useRef<THREE.Group>(null);
  useFrame(() => {
    if (g.current) g.current.visible = st.fly > 0.25 || st.space > 0;
  });
  const isl = useMemo(
    () => [
      { p: [-26, 6, -70], s: 2.4, seed: 201 },
      { p: [28, 10, -82], s: 2.8, seed: 202 },
      { p: [-40, 16, -120], s: 3.2, seed: 203 },
      { p: [44, 4, -130], s: 2.6, seed: 204 },
      { p: [-14, 22, -150], s: 1.8, seed: 205 },
    ] as { p: [number, number, number]; s: number; seed: number }[],
    [],
  );
  return (
    <group ref={g}>
      <MirrorWater />
      <Lotuses quality={quality} />
      {isl.map((i) => (
        <group key={i.seed} position={i.p} scale={i.s}>
          <FloatingIsland seed={i.seed} radius={2.6} depth={4.5} quality="medium" waterfall={Math.PI / 2} grass={['#5a4f8a', '#8a76c0', '#f0b8d8']} rockColors={['#6a5a96', '#3a2f6e', '#140f30']} glowDrips="#EBCB91" />
          <FairyTree seed={i.seed} height={2.2} crown="#f2a7c3" crown2="#ffd3e2" glow={0.3} />
        </group>
      ))}
      <Ribbons st={st} scale={26} position={[0, 18, -110]} always />
      <sprite position={[0, 18, -112]} scale={[90, 90, 1]}>
        <spriteMaterial map={glowTexture()} color="#EBCB91" transparent opacity={0.35} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <pointLight position={[0, 20, -100]} color="#ffd9a0" intensity={40} distance={200} decay={1} />
    </group>
  );
}

/** Камера по сплайну: подлёт к символу → сквозь портал → над водой к далёкой бесконечности. */
export function CameraPath({ st }: { st: Story }) {
  const { camera } = useThree();
  const cam = camera as THREE.PerspectiveCamera;
  const path = useMemo(
    () => new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 26), new THREE.Vector3(0, 0.6, 9), new THREE.Vector3(0, 0.2, -2), new THREE.Vector3(0, 1.0, -18), new THREE.Vector3(0, 2.0, -32)]),
    [],
  );
  const look = useMemo(() => new THREE.Vector3(), []);
  const near = useMemo(() => new THREE.Vector3(0, 0, -2), []);
  const far = useMemo(() => new THREE.Vector3(0, 16, -110), []);
  useFrame(({ clock }) => {
    const t = st.fly;
    const p = path.getPointAt(Math.min(1, t));
    const drift = 1 - t * 0.6;
    camera.position.set(p.x + Math.sin(clock.elapsedTime * 0.1) * 1.2 * drift + Math.sin(clock.elapsedTime * 0.07) * 0.6 * st.space, p.y + Math.cos(clock.elapsedTime * 0.13) * 0.5, p.z);
    look.copy(near).lerp(far, THREE.MathUtils.smoothstep(t, 0.45, 1));
    camera.lookAt(look);
    camera.rotation.z += Math.sin(t * Math.PI) * 0.12;
    // «рывок» перспективы при проходе через портал
    const punch = Math.exp(-Math.pow((t - 0.5) / 0.12, 2));
    cam.fov = 55 + punch * 22;
    cam.updateProjectionMatrix();
  });
  return null;
}
