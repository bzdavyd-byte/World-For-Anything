/* Интерьер Дома писем: комната, шкафы с книгами, стол, свечи, лампа, шторы, лунный луч. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { rng } from '../../lib/rng';
import { lathe } from '../geo';
import { bookSpine, paper, planks, rug, wallpaper, wood } from '../textures';
import { glowTexture } from '../common3d';
import type { Quality } from '../../types';

export const DESK_Y = 1.0;

/* ───────────── комната ───────────── */

export function Room() {
  const wp = wallpaper('#3e3066', '#4f3f80');
  const pl = planks();
  const wd = wood('dark');
  useMemo(() => {
    wp.repeat.set(5, 3);
    pl.map.repeat.set(3, 3);
    pl.normalMap.repeat.set(3, 3);
  }, [wp, pl]);
  const wall = <meshStandardMaterial color="#b8a8e0" map={wp} roughness={0.92} />;
  const panel = <meshStandardMaterial color="#8a6048" map={wd.map} normalMap={wd.normalMap} roughness={0.6} />;
  return (
    <group>
      <mesh position={[0, 3, -4]}><planeGeometry args={[8, 6]} />{wall}</mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 4, 3, 0]} rotation={[0, -s * Math.PI / 2, 0]}><planeGeometry args={[8, 6]} />{wall}</mesh>
      ))}
      {/* деревянные панели внизу стен */}
      <mesh position={[0, 0.5, -3.97]}><boxGeometry args={[8, 1.0, 0.05]} />{panel}</mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 3.97, 0.5, 0]} rotation={[0, Math.PI / 2, 0]}><boxGeometry args={[8, 1.0, 0.05]} />{panel}</mesh>
      ))}
      <mesh position={[0, 1.02, -3.94]}><boxGeometry args={[8, 0.06, 0.1]} /><meshStandardMaterial color="#5a3a2a" map={wd.map} /></mesh>
      {/* пол и ковёр */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[8, 8]} />
        <meshStandardMaterial map={pl.map} normalMap={pl.normalMap} roughness={0.45} metalness={0.05} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0.5]}>
        <planeGeometry args={[3.4, 2.4]} />
        <meshStandardMaterial map={rug()} roughness={1} />
      </mesh>
      {/* потолочные балки */}
      {[-2.6, -0.9, 0.8, 2.5].map((z) => (
        <mesh key={z} position={[0, 5.85, z]}><boxGeometry args={[8, 0.3, 0.25]} />{panel}</mesh>
      ))}
    </group>
  );
}

/* ───────────── шкафы с книгами ───────────── */

export function Bookcases({ quality }: { quality: Quality }) {
  const wd = wood('warm');
  const spine = bookSpine();
  const books = useMemo(() => {
    const r = rng(4);
    const out: { m: THREE.Matrix4; c: string }[] = [];
    const o = new THREE.Object3D();
    const cols = ['#7a3a5a', '#3a4a7a', '#a0603a', '#3a6a5a', '#6a3a7a', '#b08a4a', '#5a2a3a', '#2f5f7a'];
    for (const side of [-1, 1])
      for (let row = 0; row < 5; row++) {
        let z = -3.35;
        while (z < -1.05) {
          const h = 0.26 + r() * 0.14;
          const th = 0.06 + r() * 0.05;
          const lean = r() < 0.08;
          const lying = r() < 0.06;
          if (lying) {
            // небольшая стопка лёжа
            for (let k = 0; k < 3; k++) {
              o.position.set(side * 3.68, 1.17 + row * 0.62 + 0.03 + k * 0.05, z + 0.12);
              o.rotation.set(0, (r() - 0.5) * 0.2, Math.PI / 2);
              o.scale.set(0.045, 0.24, 0.17);
              o.updateMatrix();
              out.push({ m: o.matrix.clone(), c: cols[Math.floor(r() * cols.length)] });
            }
            z += 0.3;
            continue;
          }
          o.position.set(side * 3.7, 1.17 + row * 0.62 + h / 2 + 0.02, z + th / 2);
          o.rotation.set(lean ? side * 0.25 : 0, 0, 0);
          o.scale.set(0.2, h, th);
          o.updateMatrix();
          out.push({ m: o.matrix.clone(), c: cols[Math.floor(r() * cols.length)] });
          z += th + 0.005 + (lean ? 0.08 : 0);
          if (r() < 0.04) z += 0.15; // промежуток
        }
      }
    return quality === 'high' ? out : out.filter((_, i) => i % 3 !== 0);
  }, [quality]);
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const c = new THREE.Color();
    books.forEach((b, i) => {
      ref.current!.setMatrixAt(i, b.m);
      ref.current!.setColorAt(i, c.set(b.c));
    });
    ref.current!.instanceMatrix.needsUpdate = true;
    ref.current!.instanceColor!.needsUpdate = true;
  }, [books]);
  const bookGeo = useMemo(() => {
    // корешок обращён в комнату: UV корешка на грани +x/-x
    const g = new THREE.BoxGeometry(1, 1, 1);
    return g;
  }, []);
  useEffect(() => () => bookGeo.dispose(), [bookGeo]);
  const caseMat = <meshStandardMaterial color="#9a6a4a" map={wd.map} normalMap={wd.normalMap} roughness={0.55} />;
  return (
    <group>
      <instancedMesh ref={ref} args={[bookGeo, undefined, books.length]}>
        <meshStandardMaterial map={spine} roughness={0.7} />
      </instancedMesh>
      {[-1, 1].map((side) => (
        <group key={side}>
          {[0, 1, 2, 3, 4, 5].map((row) => (
            <mesh key={row} position={[side * 3.68, 1.15 + row * 0.62, -2.2]}>
              <boxGeometry args={[0.5, 0.04, 2.5]} />
              {caseMat}
            </mesh>
          ))}
          {[-3.45, -0.95].map((z) => (
            <mesh key={z} position={[side * 3.68, 2.7, z]}>
              <boxGeometry args={[0.5, 3.3, 0.06]} />
              {caseMat}
            </mesh>
          ))}
          <mesh position={[side * 3.93, 2.7, -2.2]}><boxGeometry args={[0.02, 3.3, 2.5]} /><meshStandardMaterial color="#3a2418" /></mesh>
          {/* карниз шкафа */}
          <mesh position={[side * 3.66, 4.42, -2.2]}><boxGeometry args={[0.6, 0.12, 2.66]} />{caseMat}</mesh>
          <mesh position={[side * 3.64, 4.52, -2.2]}><boxGeometry args={[0.66, 0.06, 2.74]} />{caseMat}</mesh>
          {/* глобус и ваза на полке */}
          <group position={[side * 3.62, 4.55, -1.5]}>
            <mesh position={[0, 0.18, 0]}><sphereGeometry args={[0.15, 20, 14]} /><meshStandardMaterial color="#5a7ab0" roughness={0.5} emissive="#203050" emissiveIntensity={0.3} /></mesh>
            <mesh position={[0, 0.18, 0]} rotation={[0.4, 0, 0]}><torusGeometry args={[0.17, 0.008, 6, 32]} /><meshStandardMaterial color="#d9b77a" metalness={0.9} roughness={0.3} /></mesh>
            <mesh position={[0, 0.02, 0]}><cylinderGeometry args={[0.06, 0.08, 0.04, 12]} /><meshStandardMaterial color="#d9b77a" metalness={0.9} roughness={0.3} /></mesh>
          </group>
        </group>
      ))}
    </group>
  );
}

/* ───────────── стол ───────────── */

export function Desk() {
  const wd = wood('warm');
  const leg = useMemo(() => lathe([[0, 0], [0.07, 0], [0.06, 0.06], [0.04, 0.12], [0.05, 0.3], [0.035, 0.5], [0.05, 0.7], [0.06, 0.8], [0.06, DESK_Y - 0.12], [0, DESK_Y - 0.12]], 12), []);
  useEffect(() => () => leg.dispose(), [leg]);
  const m = <meshStandardMaterial color="#d49a70" map={wd.map} normalMap={wd.normalMap} roughness={0.42} metalness={0.02} />;
  return (
    <group>
      <mesh position={[0, DESK_Y - 0.05, -0.85]}><boxGeometry args={[3.7, 0.1, 1.7]} />{m}</mesh>
      <mesh position={[0, DESK_Y - 0.11, -0.85]}><boxGeometry args={[3.8, 0.04, 1.8]} />{m}</mesh>
      {/* фартук с ящиками */}
      <mesh position={[0, DESK_Y - 0.28, -0.05]}><boxGeometry args={[3.4, 0.3, 0.05]} />{m}</mesh>
      {[-1.1, 0, 1.1].map((x) => (
        <group key={x} position={[x, DESK_Y - 0.28, -0.02]}>
          <mesh><boxGeometry args={[0.9, 0.22, 0.03]} />{m}</mesh>
          <mesh position={[0, 0, 0.03]}><sphereGeometry args={[0.025, 10, 8]} /><meshStandardMaterial color="#d9b77a" metalness={1} roughness={0.25} /></mesh>
        </group>
      ))}
      {[[-1.7, -1.55], [1.7, -1.55], [-1.7, -0.15], [1.7, -0.15]].map(([x, z], i) => (
        <mesh key={i} geometry={leg} position={[x, 0, z]}>{m}</mesh>
      ))}
    </group>
  );
}

/* ───────────── свеча с потёками воска и живым пламенем ───────────── */

export function Candle({ x, z, h = 0.42 }: { x: number; z: number; h?: number }) {
  const light = useRef<THREE.PointLight>(null);
  const flame = useRef<THREE.Mesh>(null);
  const geos = useMemo(() => {
    const body = lathe([[0, 0], [0.07, 0], [0.07, h * 0.6], [0.075, h * 0.62], [0.068, h * 0.75], [0.07, h], [0.04, h + 0.01], [0, h - 0.01]], 16);
    const holder = lathe([[0, 0], [0.16, 0], [0.17, 0.02], [0.12, 0.04], [0.05, 0.06], [0.06, 0.1], [0.1, 0.12], [0.1, 0.14], [0, 0.14]], 18);
    const drips: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7;
      drips.push(new THREE.CapsuleGeometry(0.012, 0.06 + (i % 2) * 0.05, 2, 6).translate(Math.cos(a) * 0.07, h - 0.06 - (i % 2) * 0.03, Math.sin(a) * 0.07));
    }
    const flameG = new THREE.SphereGeometry(0.035, 12, 10);
    const p = flameG.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const k = y > 0 ? 1 - y / 0.06 : 1;
      p.setXYZ(i, p.getX(i) * Math.max(0.15, k), y > 0 ? y * 2.6 : y, p.getZ(i) * Math.max(0.15, k));
    }
    flameG.computeVertexNormals();
    return { body, holder, drips: mergeGeometries(drips)!, flameG };
  }, [h]);
  useEffect(() => () => Object.values(geos).forEach((g) => g.dispose()), [geos]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const f = 0.85 + Math.sin(t * 13 + x) * 0.06 + Math.sin(t * 7.3 + z) * 0.05 + Math.sin(t * 23) * 0.03;
    if (light.current) light.current.intensity = 3 * f;
    if (flame.current) {
      flame.current.scale.set(1, f, 1);
      flame.current.rotation.z = Math.sin(t * 3 + x) * 0.08;
    }
  });
  const top = 0.14 + h;
  return (
    <group position={[x, DESK_Y, z]}>
      <mesh geometry={geos.holder}><meshStandardMaterial color="#d9b77a" metalness={0.95} roughness={0.25} /></mesh>
      <group position={[0, 0.14, 0]}>
        <mesh geometry={geos.body}><meshStandardMaterial color="#f6e7c8" roughness={0.55} emissive="#ffb060" emissiveIntensity={0.12} /></mesh>
        <mesh geometry={geos.drips}><meshStandardMaterial color="#fbeed6" roughness={0.5} /></mesh>
        <mesh position={[0, h + 0.03, 0]}><cylinderGeometry args={[0.004, 0.004, 0.04, 4]} /><meshBasicMaterial color="#2a1a10" /></mesh>
      </group>
      <mesh ref={flame} geometry={geos.flameG} position={[0, top + 0.06, 0]}>
        <meshBasicMaterial color="#ffd27a" toneMapped={false} />
      </mesh>
      <sprite position={[0, top + 0.09, 0]} scale={[0.22, 0.32, 1]}>
        <spriteMaterial map={glowTexture()} color="#ffcf6b" depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <sprite position={[0, top + 0.09, 0]} scale={[1.1, 1.1, 1]}>
        <spriteMaterial map={glowTexture()} color="#ffb860" transparent opacity={0.16} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <pointLight ref={light} position={[0, top + 0.15, 0]} color="#ffb870" intensity={4.5} distance={5} decay={1.6} />
    </group>
  );
}

/** Масляная лампа со стеклянной колбой. */
export function OilLamp({ x, z }: { x: number; z: number }) {
  const base = useMemo(() => lathe([[0, 0], [0.14, 0], [0.15, 0.02], [0.08, 0.06], [0.05, 0.1], [0.13, 0.18], [0.14, 0.24], [0.1, 0.28], [0.04, 0.3], [0, 0.3]], 20), []);
  const glass = useMemo(() => lathe([[0.05, 0], [0.1, 0.06], [0.11, 0.14], [0.07, 0.24], [0.05, 0.38], [0.05, 0.4]], 20), []);
  useEffect(() => () => { base.dispose(); glass.dispose(); }, [base, glass]);
  return (
    <group position={[x, DESK_Y, z]}>
      <mesh geometry={base}><meshStandardMaterial color="#c9a46a" metalness={0.95} roughness={0.22} /></mesh>
      <mesh geometry={glass} position={[0, 0.3, 0]}>
        <meshStandardMaterial color="#fff2dc" transparent opacity={0.35} roughness={0.05} emissive="#ffcf8a" emissiveIntensity={0.5} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <sprite position={[0, 0.42, 0]} scale={[0.3, 0.4, 1]}>
        <spriteMaterial map={glowTexture()} color="#ffd27a" depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <sprite position={[0, 0.42, 0]} scale={[2.2, 2.2, 1]}>
        <spriteMaterial map={glowTexture()} color="#ffb860" transparent opacity={0.14} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <pointLight position={[0, 0.5, 0]} color="#ffc078" intensity={4} distance={6} decay={1.5} />
    </group>
  );
}

/** Предметы на столе: открытая книга, чернильница с пером, листы, печать, цветок в горшке. */
export function DeskProps() {
  const pp = paper();
  const pageGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.42, 0.56, 12, 1);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + 0.21;
      p.setZ(i, Math.sin((x / 0.42) * Math.PI * 0.5) * 0.06);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  const ink = useMemo(() => lathe([[0, 0], [0.08, 0], [0.09, 0.05], [0.07, 0.1], [0.03, 0.12], [0.035, 0.15], [0, 0.15]], 16), []);
  const pot = useMemo(() => lathe([[0, 0], [0.09, 0], [0.12, 0.16], [0.13, 0.18], [0, 0.18]], 16), []);
  const quill = useMemo(() => {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0);
    sh.quadraticCurveTo(0.07, 0.25, 0.02, 0.6);
    sh.quadraticCurveTo(-0.04, 0.3, 0, 0);
    return new THREE.ShapeGeometry(sh, 8);
  }, []);
  useEffect(() => () => { pageGeo.dispose(); ink.dispose(); pot.dispose(); quill.dispose(); }, [pageGeo, ink, pot, quill]);
  const paperM = <meshStandardMaterial map={pp} color="#e2d6c8" roughness={0.95} side={THREE.DoubleSide} />;
  return (
    <group>
      {/* открытая книга */}
      <group position={[-0.95, DESK_Y + 0.03, -0.55]} rotation={[-Math.PI / 2, 0, 0.25]}>
        <mesh position={[0, 0, -0.01]}><boxGeometry args={[0.9, 0.6, 0.03]} /><meshStandardMaterial color="#6a2a3a" roughness={0.7} /></mesh>
        <mesh geometry={pageGeo} position={[0.215, 0, 0.02]}>{paperM}</mesh>
        <mesh geometry={pageGeo} position={[-0.215, 0, 0.02]} rotation={[0, Math.PI, 0]}>{paperM}</mesh>
      </group>
      {/* листы бумаги */}
      {[[0.55, -0.45, 0.2], [0.75, -0.6, -0.3], [0.35, -0.75, 0.6]].map(([x, z, r], i) => (
        <mesh key={i} position={[x, DESK_Y + 0.005 + i * 0.002, z]} rotation={[-Math.PI / 2, 0, r]}>
          <planeGeometry args={[0.4, 0.52]} />
          {paperM}
        </mesh>
      ))}
      {/* чернильница и перо */}
      <group position={[1.25, DESK_Y, -0.45]}>
        <mesh geometry={ink}><meshStandardMaterial color="#2a2458" transparent opacity={0.75} roughness={0.05} metalness={0.2} /></mesh>
        <mesh position={[0, 0.16, 0]}><cylinderGeometry args={[0.04, 0.04, 0.02, 12]} /><meshStandardMaterial color="#d9b77a" metalness={1} roughness={0.25} /></mesh>
        <mesh geometry={quill} position={[0.02, 0.12, 0]} rotation={[0, 0.6, -0.45]}>
          <meshStandardMaterial color="#efe6f8" side={THREE.DoubleSide} roughness={0.7} emissive="#b8a1e3" emissiveIntensity={0.15} />
        </mesh>
      </group>
      {/* печать для сургуча */}
      <group position={[0.95, DESK_Y, -0.2]}>
        <mesh position={[0, 0.1, 0]}><cylinderGeometry args={[0.025, 0.03, 0.18, 10]} /><meshStandardMaterial color="#4a2a3a" roughness={0.5} /></mesh>
        <mesh position={[0, 0.015, 0]}><cylinderGeometry args={[0.04, 0.04, 0.03, 14]} /><meshStandardMaterial color="#d9b77a" metalness={1} roughness={0.25} /></mesh>
      </group>
      {/* цветок в горшке */}
      <group position={[-1.3, DESK_Y, -1.45]}>
        <mesh geometry={pot}><meshStandardMaterial color="#c07a5a" roughness={0.8} /></mesh>
        {Array.from({ length: 7 }, (_, i) => (
          <mesh key={i} position={[Math.cos(i) * 0.06, 0.32 + (i % 3) * 0.06, Math.sin(i) * 0.06]} scale={[0.06, 0.03, 0.12]} rotation={[0.6, i, 0]}>
            <sphereGeometry args={[1, 8, 6]} />
            <meshStandardMaterial color="#5f9a6f" roughness={0.8} />
          </mesh>
        ))}
        {[0, 2, 4].map((i) => (
          <mesh key={i} position={[Math.cos(i) * 0.05, 0.45, Math.sin(i) * 0.05]}>
            <sphereGeometry args={[0.035, 10, 8]} />
            <meshStandardMaterial color="#f5b8d2" emissive="#f5a0c0" emissiveIntensity={0.4} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/* ───────────── шторы, лунный луч, капли на стекле ───────────── */

export function Curtains() {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.9, 4.2, 24, 12);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i);
      const gather = 1 - Math.pow(Math.max(0, (y + 0.4) / 2.5), 2) * 0.0;
      p.setZ(i, Math.sin(x * 22) * 0.06 * gather + (y < -0.5 ? 0 : 0));
      // подхват: внизу ткань собрана к краю
      const t = Math.max(0, Math.min(1, (0.2 - y) / 1.6));
      p.setX(i, x * (1 - t * 0.35));
    }
    g.computeVertexNormals();
    return g;
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <group>
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={geo} position={[s * 1.85, 3.15, -3.82]} rotation={[0, 0, 0]}>
          <meshStandardMaterial color="#7a3a62" roughness={0.85} side={THREE.DoubleSide} emissive="#3a1530" emissiveIntensity={0.2} />
        </mesh>
      ))}
      <mesh position={[0, 5.3, -3.8]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.03, 0.03, 4.6, 8]} />
        <meshStandardMaterial color="#d9b77a" metalness={0.9} roughness={0.3} />
      </mesh>
    </group>
  );
}

/** Лунный луч из окна с медленно парящими пылинками. */
export function Moonbeam({ quality }: { quality: Quality }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { uTime: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
        fragmentShader: 'uniform float uTime; varying vec2 vUv; void main(){ float a = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x) * smoothstep(0.0, 0.6, vUv.y) * (0.75 + 0.25*sin(vUv.x*30.0 + uTime*0.4)) * 0.09; gl_FragColor = vec4(vec3(0.75,0.82,1.0)*a, a);} ',
      }),
    [],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame((_, dt) => (mat.uniforms.uTime.value += dt));
  const dust = useMemo(() => {
    const n = quality === 'high' ? 140 : 60;
    const g = new THREE.BufferGeometry();
    const pts: number[] = [];
    for (let i = 0; i < n; i++) {
      const t = Math.random();
      pts.push((Math.random() - 0.5) * 2, 4.2 - t * 3.2, -3.6 + t * 2.4 + (Math.random() - 0.5) * 0.6);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, [quality]);
  useEffect(() => () => dust.dispose(), [dust]);
  const dref = useRef<THREE.Points>(null);
  useFrame(({ clock }) => {
    if (dref.current) {
      dref.current.position.y = Math.sin(clock.elapsedTime * 0.2) * 0.1;
      dref.current.rotation.y = Math.sin(clock.elapsedTime * 0.1) * 0.05;
    }
  });
  return (
    <group>
      <mesh material={mat} position={[0, 2.6, -2.4]} rotation={[-0.95, 0, 0]}>
        <planeGeometry args={[2.4, 4.4]} />
      </mesh>
      <points ref={dref} geometry={dust}>
        <pointsMaterial map={glowTexture()} color="#dfe6ff" size={0.05} transparent opacity={0.8} depthWrite={false} blending={THREE.AdditiveBlending} />
      </points>
    </group>
  );
}

/** Капли и струйки дождя на стекле. */
export function RainGlass() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: { uTime: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
        fragmentShader: `uniform float uTime; varying vec2 vUv;
          float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)))*43758.5); }
          void main(){
            vec2 uv = vUv * vec2(14.0, 9.0);
            vec2 id = floor(uv);
            float a = 0.0;
            // неподвижные капли
            vec2 f = fract(uv) - 0.5;
            float r = h(id) * 0.18;
            a += smoothstep(r, r * 0.4, length(f + (vec2(h(id+3.0), h(id+7.0)) - 0.5) * 0.5)) * step(0.55, h(id + 1.0));
            // стекающие струйки
            float col = floor(vUv.x * 30.0);
            float sp = 0.15 + h(vec2(col, 1.0)) * 0.2;
            float y = fract(vUv.y + uTime * sp + h(vec2(col, 2.0)));
            float trail = smoothstep(0.08, 0.0, abs(fract(vUv.x * 30.0) - 0.5)) * smoothstep(0.0, 0.25, y) * step(0.7, h(vec2(col, 5.0)));
            a += trail * 0.5;
            gl_FragColor = vec4(vec3(0.85, 0.9, 1.0), a * 0.35);
          }`,
      }),
    [],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame((_, dt) => (mat.uniforms.uTime.value += dt));
  return (
    <mesh material={mat} position={[0, 3.25, -3.9]}>
      <planeGeometry args={[2.6, 3.4]} />
    </mesh>
  );
}

const BASE = import.meta.env.BASE_URL;
const STEP = 0.024;
let bundleLoad: Promise<THREE.Object3D | null> | null = null;
/** Модель связки писем (сделана в Blender). Если файл не загрузился — остаётся запасная процедурная стопка. */
function loadBundle() {
  bundleLoad ??= new GLTFLoader().loadAsync(`${BASE}models/letter_bundle.glb`).then((g) => g.scene).catch(() => null);
  return bundleLoad;
}

/** Одна связка писем: n конвертов, лента с бантом и сургучная печать цвета категории. */
function Bundle({ model, n, color, open }: { model: THREE.Object3D; n: number; color: string; open: boolean }) {
  const obj = useMemo(() => {
    const o = model.clone(true);
    const tint = new Map<string, THREE.MeshStandardMaterial>();
    o.traverse((c) => {
      const m = c as THREE.Mesh;
      if (!m.isMesh) return;
      const mm = m.material as THREE.MeshStandardMaterial;
      if (mm.name.startsWith('Paper')) {
        if (!tint.has(mm.name)) { const t = mm.clone(); t.color.multiplyScalar(0.78); tint.set(mm.name, t); }
        m.material = tint.get(mm.name)!;
      } else if (mm.name === 'Ribbon' || mm.name === 'Wax') {
        if (!tint.has(mm.name)) {
          const t = mm.clone();
          t.color = new THREE.Color(color);
          if (mm.name === 'Ribbon') t.color.lerp(new THREE.Color('#ffffff'), 0.08);
          else t.color.multiplyScalar(0.8);
          tint.set(mm.name, t);
        }
        m.material = tint.get(mm.name)!;
      }
    });
    return o;
  }, [model, color]);
  useEffect(() => () => {
    const seen = new Set<THREE.Material>();
    obj.traverse((c) => {
      const m = (c as THREE.Mesh).material as THREE.Material | undefined;
      if (m && (m.name === 'Ribbon' || m.name === 'Wax' || m.name.startsWith('Paper')) && !seen.has(m)) { seen.add(m); m.dispose(); }
    });
  }, [obj]);
  useEffect(() => {
    for (let k = 0; k < 5; k++) {
      const v = k < n;
      const e = obj.getObjectByName(`Env_${k}`); const f = obj.getObjectByName(`Flap_${k}`);
      if (e) e.visible = v;
      if (f) f.visible = v;
    }
    const band = obj.getObjectByName('Band'); const top = obj.getObjectByName('Top');
    if (band) { band.visible = open; band.scale.y = (n * STEP + 0.006) / (5 * STEP + 0.006); }
    if (top) { top.visible = open; top.position.y = n * STEP; }
  }, [obj, n, open]);
  return <primitive object={obj} />;
}

/** Стопки писем: модель из Blender (связка конвертов с лентой и сургучной печатью). */
export function Stacks({ stacks, counts, colors }: { stacks: [number, number][]; counts: number[]; colors: string[] }) {
  const pp = paper();
  const [model, setModel] = useState<THREE.Object3D | null>(null);
  useEffect(() => {
    let alive = true;
    void loadBundle().then((m) => alive && setModel(m));
    return () => { alive = false; };
  }, []);
  return (
    <group>
      {stacks.map(([x, z], i) => {
        const n = Math.min(5, 1 + Math.ceil(counts[i] / 4));
        if (model) {
          return (
            <group key={i} position={[x, DESK_Y + 0.003, z]} rotation={[0, (i % 3 - 1) * 0.18 + (i % 2 ? 0.1 : -0.1), 0]}>
              <Bundle model={model} n={n} color={colors[i]} open={counts[i] > 0} />
            </group>
          );
        }
        return (
          <group key={i} position={[x, DESK_Y + 0.01, z]} rotation={[0, (i % 3 - 1) * 0.18, 0]}>
            {Array.from({ length: n }, (_, k) => (
              <mesh key={k} position={[k * 0.012, 0.012 + k * 0.024, -k * 0.008]} rotation={[0, (k % 2 ? 0.07 : -0.05), 0]}>
                <boxGeometry args={[0.5, 0.02, 0.33]} />
                <meshStandardMaterial map={pp} color={k % 2 ? '#d9c8b8' : '#e6d8c8'} roughness={0.95} />
              </mesh>
            ))}
            {counts[i] > 0 && (
              <>
                <mesh position={[0, n * 0.012 + 0.004, 0]}>
                  <boxGeometry args={[0.04, n * 0.024 + 0.012, 0.34]} />
                  <meshStandardMaterial color={colors[i]} roughness={0.6} />
                </mesh>
                <mesh position={[0, n * 0.024 + 0.02, 0.02]} rotation={[-Math.PI / 2, 0, 0]}>
                  <circleGeometry args={[0.055, 18]} />
                  <meshStandardMaterial color={colors[i]} roughness={0.35} metalness={0.1} />
                </mesh>
              </>
            )}
          </group>
        );
      })}
    </group>
  );
}
