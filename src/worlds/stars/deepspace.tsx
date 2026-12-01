/* Глубокий космос для Мира звёзд: галактики, планета, луна, сияние, горы на горизонте. */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { galaxy, moonMaps } from '../textures';
import { glowTexture } from '../common3d';
import { fbm3 } from '../geo';
import type { Quality } from '../../types';

export const dirOf = (az: number, el: number, out = new THREE.Vector3()) => out.set(-Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));

/** Луна — освещённая сфера с кратерами, мягким ореолом и лучом света. */
export function Moon3D({ position }: { position: THREE.Vector3 }) {
  const mm = moonMaps();
  const ref = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => ref.current && (ref.current.rotation.y += dt * 0.01));
  const light = useMemo(() => {
    const l = new THREE.DirectionalLight('#fff4e0', 2.6);
    l.position.copy(position).add(new THREE.Vector3(40, 10, 30));
    l.target.position.copy(position);
    return l;
  }, [position]);
  return (
    <group>
      <primitive object={light} />
      <primitive object={light.target} />
      <mesh ref={ref} position={position} scale={5.5}>
        <sphereGeometry args={[1, 48, 32]} />
        <meshStandardMaterial map={mm.map} normalMap={mm.normalMap} normalScale={new THREE.Vector2(1.2, 1.2)} roughness={1} emissive="#3a3a6a" emissiveIntensity={0.15} />
      </mesh>
      <sprite position={position} scale={[30, 30, 1]}>
        <spriteMaterial map={glowTexture()} color="#D6E5FF" transparent opacity={0.28} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <sprite position={position} scale={[70, 70, 1]}>
        <spriteMaterial map={glowTexture()} color="#9fb0ff" transparent opacity={0.1} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
    </group>
  );
}

/** Планета с кольцами вдали — добавляет масштаб. */
export function RingedPlanet({ az, el, dist }: { az: number; el: number; dist: number }) {
  const p = useMemo(() => dirOf(az, el).multiplyScalar(dist), [az, el, dist]);
  const ringTex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 4;
    const g = c.getContext('2d')!;
    for (let x = 0; x < 256; x++) {
      const t = x / 255;
      const a = (0.25 + 0.75 * Math.abs(Math.sin(t * 40) * Math.sin(t * 7))) * Math.sin(t * Math.PI);
      g.fillStyle = `rgba(${230 - t * 40},${200 - t * 30},${240},${a})`;
      g.fillRect(x, 0, 1, 4);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  const ringGeo = useMemo(() => {
    const g = new THREE.RingGeometry(1.4, 2.4, 96, 1);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const r = Math.hypot(pos.getX(i), pos.getY(i));
      uv.setXY(i, (r - 1.4) / 1.0, 0.5);
    }
    return g;
  }, []);
  useEffect(() => () => { ringTex.dispose(); ringGeo.dispose(); }, [ringTex, ringGeo]);
  const ref = useRef<THREE.Group>(null);
  useEffect(() => ref.current?.lookAt(0, 0, 0), []);
  return (
    <group ref={ref} position={p} scale={7}>
      <mesh>
        <sphereGeometry args={[1, 40, 24]} />
        <meshStandardMaterial color="#b89ad8" emissive="#3b2a6e" emissiveIntensity={0.5} roughness={0.8} />
      </mesh>
      <mesh geometry={ringGeo} rotation={[1.15, 0.3, 0]}>
        <meshBasicMaterial map={ringTex} transparent side={THREE.DoubleSide} depthWrite={false} opacity={0.85} />
      </mesh>
    </group>
  );
}

/** Далёкие спиральные галактики. */
export function Galaxies() {
  const list = [
    { az: -1.3, el: 0.75, s: 70, seed: 1, rot: 0.6, c: ['#ffe8d0', '#f5b8d2', '#b8a1e3'] },
    { az: 0.45, el: 1.05, s: 40, seed: 2, rot: -0.4, c: ['#fff1f5', '#d6e5ff', '#b8e0d2'] },
    { az: -0.35, el: 0.35, s: 26, seed: 3, rot: 1.2, c: ['#ebcb91', '#f5b8d2', '#fff1f5'] },
    { az: 1.6, el: 0.4, s: 34, seed: 4, rot: 0.2, c: ['#d6e5ff', '#b8a1e3', '#f5b8d2'] },
  ];
  return (
    <>
      {list.map((g) => (
        <sprite key={g.seed} position={dirOf(g.az, g.el).multiplyScalar(170)} scale={[g.s, g.s * 0.55, 1]}>
          <spriteMaterial map={galaxy(g.seed, g.c)} rotation={g.rot} transparent opacity={0.85} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
      ))}
    </>
  );
}

/** Полярное сияние: вертикальные «занавеси» света, медленно колышутся. */
export function Aurora({ quality }: { quality: Quality }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 } },
        vertexShader: 'varying vec2 vUv; uniform float uTime; void main(){ vUv = uv; vec3 p = position; p.z += sin(uv.x*12.0 + uTime*0.3)*6.0; gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.0);} ',
        fragmentShader: `uniform float uTime; varying vec2 vUv;
          float h(float x){ return fract(sin(x*91.7)*43758.5); }
          float n(float x){ float i = floor(x); float f = fract(x); f = f*f*(3.0-2.0*f); return mix(h(i), h(i+1.0), f); }
          void main(){
            float x = vUv.x * 40.0;
            float curtain = n(x + uTime*0.4) * 0.6 + n(x*2.7 - uTime*0.25) * 0.4;
            float rays = 0.6 + 0.4 * n(x * 8.0 + uTime);
            float v = vUv.y;
            float a = curtain * rays * smoothstep(0.0, 0.25, v) * smoothstep(1.0, 0.35, v);
            a *= smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
            vec3 c = mix(vec3(0.45, 0.95, 0.75), vec3(0.75, 0.55, 1.0), smoothstep(0.2, 0.9, v));
            gl_FragColor = vec4(c * a * 0.55, a * 0.55);
           gl_FragColor = linearToOutputTexel(vec4(pow(max(gl_FragColor.rgb, vec3(0.0)), vec3(2.2)), gl_FragColor.a)); }`,
      }),
    [],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame((_, dt) => (mat.uniforms.uTime.value += dt));
  const geo = useMemo(() => {
    // дуга на севере, от горизонта вверх
    const g = new THREE.PlaneGeometry(1, 1, quality === 'high' ? 120 : 60, 1);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) + 0.5, v = p.getY(i) + 0.5;
      const az = -0.7 + u * 1.4;
      const el = 0.1 + v * 0.3 + Math.sin(u * 5) * 0.04;
      const d = dirOf(az, el).multiplyScalar(140);
      p.setXYZ(i, d.x, d.y, d.z);
    }
    return g;
  }, [quality]);
  useEffect(() => () => geo.dispose(), [geo]);
  return <mesh geometry={geo} material={mat} frustumCulled={false} />;
}

/** Два слоя гор у горизонта с подсвеченной кромкой и огоньками. */
export function Mountains() {
  const layers = useMemo(() => {
    const make = (radius: number, hMax: number, seed: number, top: string, bottom: string) => {
      const N = 220;
      const pos: number[] = [], col: number[] = [], idx: number[] = [];
      const ct = new THREE.Color(top), cb = new THREE.Color(bottom);
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * Math.PI * 2;
        const ridge = fbm3(Math.cos(a) * 7, Math.sin(a) * 7, seed, 5, seed);
        const peak = Math.pow(Math.max(0, ridge - 0.3) / 0.7, 1.3) * (0.6 + 0.4 * Math.abs(Math.sin(a * 23)));
        const h = radius * Math.tan(0.02 + peak * hMax);
        const x = Math.sin(a) * radius, z = Math.cos(a) * radius;
        pos.push(x, -radius * 0.4, z, x, h, z);
        col.push(cb.r, cb.g, cb.b, ct.r, ct.g, ct.b);
      }
      for (let i = 0; i < N; i++) {
        const a = i * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      return g;
    };
    return [make(150, 0.3, 7, '#2e2458', '#0c0a22'), make(110, 0.2, 13, '#1a1438', '#06051a')];
  }, []);
  useEffect(() => () => layers.forEach((l) => l.dispose()), [layers]);
  const lights = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pts: number[] = [];
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = 108;
      pts.push(Math.sin(a) * d, d * Math.tan(0.005 + Math.random() * 0.02), Math.cos(a) * d);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, []);
  useEffect(() => () => lights.dispose(), [lights]);
  return (
    <group>
      {layers.map((g, i) => (
        <mesh key={i} geometry={g}>
          <meshBasicMaterial vertexColors side={THREE.DoubleSide} />
        </mesh>
      ))}
      <points geometry={lights}>
        <pointsMaterial map={glowTexture()} color="#ffc98a" size={2.2} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </points>
      {/* дымка у горизонта */}
      <mesh>
        <cylinderGeometry args={[100, 100, 22, 64, 1, true]} />
        <meshBasicMaterial color="#5a4a9a" transparent opacity={0.06} side={THREE.BackSide} depthWrite={false} />
      </mesh>
    </group>
  );
}
