/* Детальные парящие острова и их архитектура (карта вселенной, дерево). */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from '../lib/rng';
import { makeIsland, taperedTube, lathe, fbm3 } from './geo';
import { stone, bark, wood, paper } from './textures';
import { glowTexture } from './common3d';
import { Waterfall } from './fx';
import type { Quality } from '../types';

/* ───────────── остров ───────────── */

export interface IslandProps {
  seed: number;
  radius?: number;
  depth?: number;
  grass?: string[];
  rockColors?: [string, string, string];
  hot?: boolean;
  quality?: Quality;
  waterfall?: number | null; // угол водопада
  vines?: string;
  glowDrips?: string;
}

export function FloatingIsland({ seed, radius = 2, depth = 3.2, grass, rockColors, hot = false, quality = 'high', waterfall = null, vines = '#8fd1a8', glowDrips = '#b8a1e3' }: IslandProps) {
  const hi = quality === 'high';
  const isl = useMemo(() => makeIsland({ seed, radius, depth, seg: hi ? 56 : 36, rings: hi ? 16 : 10, grass, rockColors }), [seed, radius, depth, hi, grass, rockColors]);
  useEffect(() => () => { isl.rock.dispose(); isl.top.dispose(); }, [isl]);
  const rockTex = stone();
  const rockMat = useRef<THREE.MeshStandardMaterial>(null);
  const topMat = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(() => {
    const k = hot ? 1 : 0;
    if (rockMat.current) rockMat.current.emissiveIntensity += (0.12 + k * 0.35 - rockMat.current.emissiveIntensity) * 0.1;
    if (topMat.current) topMat.current.emissiveIntensity += (k * 0.25 - topMat.current.emissiveIntensity) * 0.1;
  });

  /* камни, травинки, лианы и светящиеся капли — по одному draw call на тип */
  const details = useMemo(() => {
    const r = rng(seed * 13 + 1);
    const boulders: THREE.Matrix4[] = [];
    const tufts: THREE.Matrix4[] = [];
    const vineM: THREE.Matrix4[] = [];
    const o = new THREE.Object3D();
    for (let i = 0; i < 6; i++) {
      const a = r() * Math.PI * 2, d = isl.rim(a) * (0.72 + r() * 0.2);
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      o.position.set(x, isl.heightAt(x, z) + 0.01, z);
      o.rotation.set(r() * 3, r() * 3, r() * 3);
      const s = Math.min(radius, 2.4) * (0.04 + r() * 0.06);
      o.scale.set(s * (1 + r() * 0.6), s * 0.7, s);
      o.updateMatrix();
      boulders.push(o.matrix.clone());
    }
    const nT = Math.round((hi ? 140 : 60) * Math.max(1, (radius * radius) / 6));
    for (let i = 0; i < nT; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * isl.rim(a) * 0.95;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      o.position.set(x, isl.heightAt(x, z), z);
      o.rotation.set((r() - 0.5) * 0.4, r() * 3, (r() - 0.5) * 0.4);
      const bush = i % 7 === 0;
      const s = Math.min(radius, 2.4) * (bush ? 0.06 + r() * 0.04 : 0.016 + r() * 0.014);
      o.scale.set(s, s * (bush ? 0.7 : 1), s);
      o.updateMatrix();
      tufts.push(o.matrix.clone());
    }
    const nV = hi ? 22 : 10;
    for (let i = 0; i < nV; i++) {
      const a = r() * Math.PI * 2, d = isl.rim(a) * 0.97;
      o.position.set(Math.cos(a) * d, -radius * 0.02, Math.sin(a) * d);
      o.rotation.set(0, -a + Math.PI / 2, 0);
      const len = depth * (0.1 + r() * 0.25);
      o.scale.set(1, len, 1);
      o.updateMatrix();
      vineM.push(o.matrix.clone());
    }
    return { boulders, tufts, vineM };
  }, [seed, isl, radius, depth, hi]);

  const bRef = useRef<THREE.InstancedMesh>(null);
  const tRef = useRef<THREE.InstancedMesh>(null);
  const vRef = useRef<THREE.InstancedMesh>(null);
  const dRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    details.boulders.forEach((m, i) => bRef.current!.setMatrixAt(i, m));
    const fc = new THREE.Color();
    const pal = ['#f5b8d2', '#fff1f5', '#b8a1e3', '#ebcb91', '#ff9fb8', '#d6e5ff'];
    details.tufts.forEach((m, i) => {
      tRef.current!.setMatrixAt(i, m);
      tRef.current!.setColorAt(i, fc.set(i % 7 === 0 ? (grass?.[0] ?? '#4f8a6f') : pal[i % pal.length]));
    });
    if (tRef.current!.instanceColor) tRef.current!.instanceColor.needsUpdate = true;
    details.vineM.forEach((m, i) => vRef.current!.setMatrixAt(i, m));
    const o = new THREE.Object3D();
    isl.hangs.forEach((h, i) => {
      o.position.set(h.x * 0.9, h.y - h.len - 0.05, h.z * 0.9);
      o.scale.setScalar(radius * 0.05);
      o.updateMatrix();
      dRef.current!.setMatrixAt(i, o.matrix);
    });
    [bRef, tRef, vRef, dRef].forEach((r) => (r.current!.instanceMatrix.needsUpdate = true));
  }, [details, isl, radius]);

  const vineGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.03 * radius, 1, 1, 6);
    g.translate(0, -0.5, 0);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getY(i) * 6) * 0.04 * radius);
    return g;
  }, [radius]);
  const tuftGeo = useMemo(() => new THREE.IcosahedronGeometry(1, 0).translate(0, 0.6, 0), []);
  useEffect(() => () => { vineGeo.dispose(); tuftGeo.dispose(); }, [vineGeo, tuftGeo]);
  const wf = waterfall;

  return (
    <group>
      <mesh geometry={isl.rock}>
        <meshStandardMaterial ref={rockMat} vertexColors map={rockTex.map} normalMap={rockTex.normalMap} normalScale={new THREE.Vector2(0.9, 0.9)} roughness={0.92} emissive="#3a2a66" emissiveIntensity={0.12} />
      </mesh>
      <mesh geometry={isl.top}>
        <meshStandardMaterial ref={topMat} vertexColors roughness={0.95} emissive="#3a6a5a" emissiveIntensity={0} />
      </mesh>
      <instancedMesh ref={bRef} args={[undefined, undefined, details.boulders.length]}>
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color="#b9aed2" roughness={0.9} flatShading />
      </instancedMesh>
      <instancedMesh ref={tRef} args={[tuftGeo, undefined, details.tufts.length]}>
        <meshStandardMaterial roughness={0.9} emissive="#ffffff" emissiveIntensity={0.08} flatShading />
      </instancedMesh>
      <instancedMesh ref={vRef} args={[vineGeo, undefined, details.vineM.length]}>
        <meshStandardMaterial color={vines} side={THREE.DoubleSide} roughness={1} transparent opacity={0.8} />
      </instancedMesh>
      <instancedMesh ref={dRef} args={[undefined, undefined, isl.hangs.length]}>
        <octahedronGeometry args={[1, 0]} />
        <meshBasicMaterial color={glowDrips} toneMapped={false} />
      </instancedMesh>
      {wf !== null && (
        <>
          <Waterfall position={[Math.cos(wf) * isl.rim(wf) * 0.99, 0.02, Math.sin(wf) * isl.rim(wf) * 0.99]} rotation={-wf + Math.PI / 2} width={radius * 0.2} height={depth * 1.15} />
          <mesh position={[Math.cos(wf) * isl.rim(wf) * 0.7, isl.heightAt(Math.cos(wf) * isl.rim(wf) * 0.7, Math.sin(wf) * isl.rim(wf) * 0.7) + 0.015, Math.sin(wf) * isl.rim(wf) * 0.7]} rotation={[-Math.PI / 2, 0, wf]}>
            <planeGeometry args={[isl.rim(wf) * 0.6, radius * 0.12]} />
            <meshStandardMaterial color="#9cc4ff" emissive="#7fa8ff" emissiveIntensity={0.6} roughness={0.1} metalness={0.3} />
          </mesh>
          <sprite position={[Math.cos(wf) * isl.rim(wf), -depth * 1.12, Math.sin(wf) * isl.rim(wf)]} scale={[radius * 1.4, radius * 0.9, 1]}>
            <spriteMaterial map={glowTexture()} color="#cfe0ff" transparent opacity={0.5} depthWrite={false} blending={THREE.AdditiveBlending} />
          </sprite>
        </>
      )}
    </group>
  );
}

/** Совместимость со старым кодом: простая скала-основание. */
export function useRockGeometry(seed: number, radius = 1.6, depth = 2.6) {
  const g = useMemo(() => makeIsland({ seed, radius, depth, seg: 40, rings: 12 }), [seed, radius, depth]);
  useEffect(() => () => { g.rock.dispose(); g.top.dispose(); }, [g]);
  return g.rock;
}

/* ───────────── кристаллы ───────────── */

let crystalGeo: THREE.BufferGeometry | null = null;
function crystal() {
  if (crystalGeo) return crystalGeo;
  const body = new THREE.CylinderGeometry(0.5, 0.5, 2, 6, 1).toNonIndexed();
  const tip = new THREE.ConeGeometry(0.5, 0.8, 6, 1).translate(0, 1.4, 0).toNonIndexed();
  const bot = new THREE.ConeGeometry(0.5, 0.3, 6, 1).rotateX(Math.PI).translate(0, -1.15, 0).toNonIndexed();
  crystalGeo = mergeGeometries([body, tip, bot])!;
  crystalGeo.computeVertexNormals();
  return crystalGeo;
}

export function CrystalCluster({ seed = 1, scale = 1, colors = ['#D6E5FF', '#B8A1E3', '#F5B8D2'], count = 9 }: { seed?: number; scale?: number; colors?: string[]; count?: number }) {
  const items = useMemo(() => {
    const r = rng(seed);
    return Array.from({ length: count }, (_, i) => {
      const main = i === 0;
      const a = r() * Math.PI * 2, d = main ? 0 : 0.15 + r() * 0.45;
      const h = main ? 1.25 : 0.35 + r() * 0.7;
      return {
        p: [Math.cos(a) * d, h * 0.45, Math.sin(a) * d] as [number, number, number],
        rot: [main ? 0 : Math.cos(a) * (0.35 + r() * 0.3), r() * 3, main ? 0.05 : -Math.sin(a) * (0.35 + r() * 0.3)] as [number, number, number],
        s: [main ? 0.22 : 0.08 + r() * 0.1, h * 0.5, main ? 0.22 : 0.08 + r() * 0.1] as [number, number, number],
        c: colors[i % colors.length],
      };
    });
  }, [seed, colors, count]);
  return (
    <group scale={scale}>
      {items.map((it, i) => (
        <mesh key={i} geometry={crystal()} position={it.p} rotation={it.rot} scale={it.s}>
          <meshStandardMaterial color={it.c} emissive={it.c} emissiveIntensity={i === 0 ? 1.4 : 0.9} transparent opacity={0.9} roughness={0.08} metalness={0.2} flatShading />
        </mesh>
      ))}
      <pointLight position={[0, 0.9, 0]} color={colors[0]} intensity={2.5} distance={4} />
    </group>
  );
}

/* ───────────── деревья ───────────── */

/** Сказочное дерево: изогнутый ствол-трубка, ветви и пышные облака кроны. */
export function FairyTree({ seed = 1, height = 1.6, crown = '#f2a7c3', crown2 = '#f9cadb', trunk = '#5c4466', clusters = 18, glow = 0.12 }: { seed?: number; height?: number; crown?: string; crown2?: string; trunk?: string; clusters?: number; glow?: number }) {
  const { trunkGeo, blobs } = useMemo(() => {
    const r = rng(seed);
    const parts: THREE.BufferGeometry[] = [];
    const lean = (r() - 0.5) * 0.3;
    const pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(lean * 0.3, height * 0.35, 0.05), new THREE.Vector3(lean, height * 0.7, -0.05), new THREE.Vector3(lean * 1.2, height, 0)];
    const main = new THREE.CatmullRomCurve3(pts);
    parts.push(taperedTube(main, 12, 7, (t) => height * (0.09 * (1 - t) + 0.025) * (t < 0.08 ? 1 + (0.08 - t) * 8 : 1), 1));
    const tipPts: THREE.Vector3[] = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + r();
      const start = main.getPointAt(0.55 + r() * 0.3);
      const end = start.clone().add(new THREE.Vector3(Math.cos(a) * height * 0.38, height * (0.2 + r() * 0.2), Math.sin(a) * height * 0.38));
      const mid = start.clone().lerp(end, 0.5).add(new THREE.Vector3(0, height * 0.08, 0));
      parts.push(taperedTube(new THREE.CatmullRomCurve3([start, mid, end]), 6, 5, (t) => height * 0.035 * (1 - t * 0.7), 1));
      tipPts.push(end);
    }
    tipPts.push(main.getPointAt(1));
    const blobs = Array.from({ length: clusters }, (_, i) => {
      const base = tipPts[i % tipPts.length];
      return {
        p: [base.x + (r() - 0.5) * height * 0.42, base.y + (r() - 0.35) * height * 0.28, base.z + (r() - 0.5) * height * 0.42] as [number, number, number],
        s: height * (0.11 + r() * 0.09),
        c: i % 3 === 0 ? crown2 : crown,
      };
    });
    const g = mergeGeometries(parts)!;
    parts.forEach((p) => p.dispose());
    return { trunkGeo: g, blobs };
  }, [seed, height, clusters, crown, crown2]);
  useEffect(() => () => trunkGeo.dispose(), [trunkGeo]);
  const blobGeo = useMemo(() => {
    const g = new THREE.IcosahedronGeometry(1, 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = fbm3(v.x * 2 + seed, v.y * 2, v.z * 2, 3, seed);
      v.multiplyScalar(0.8 + n * 0.45);
      v.y *= 0.8;
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  }, [seed]);
  useEffect(() => () => blobGeo.dispose(), [blobGeo]);
  const bk = bark();
  return (
    <group>
      <mesh geometry={trunkGeo}>
        <meshStandardMaterial color={trunk} map={bk.map} normalMap={bk.normalMap} roughness={0.9} />
      </mesh>
      {blobs.map((b, i) => (
        <mesh key={i} geometry={blobGeo} position={b.p} scale={b.s} rotation={[i, i * 2, 0]}>
          <meshStandardMaterial color={b.c} emissive={b.c} emissiveIntensity={glow} roughness={0.85} flatShading />
        </mesh>
      ))}
    </group>
  );
}

/* ───────────── декор островов карты ───────────── */

export function StarsDecor() {
  return (
    <group>
      <CrystalCluster seed={11} scale={0.9} count={9} />
      <group position={[0.85, 0, 0.55]}><CrystalCluster seed={4} scale={0.45} count={5} colors={['#F5B8D2', '#D6E5FF']} /></group>
      <group position={[-0.8, 0, -0.4]}><CrystalCluster seed={7} scale={0.4} count={5} colors={['#B8A1E3', '#FFF1F5']} /></group>
      {/* маленький телескоп */}
      <group position={[-0.7, 0.05, 0.75]} rotation={[0, 0.8, 0]}>
        {[-1, 0, 1].map((k) => (
          <mesh key={k} position={[Math.cos(k * 2.1) * 0.1, 0.15, Math.sin(k * 2.1) * 0.1]} rotation={[Math.sin(k * 2.1) * 0.3, 0, -Math.cos(k * 2.1) * 0.3]}>
            <cylinderGeometry args={[0.012, 0.012, 0.32, 5]} />
            <meshStandardMaterial color="#6b4c3a" />
          </mesh>
        ))}
        <mesh position={[0, 0.34, 0]} rotation={[0, 0, -0.9]}>
          <cylinderGeometry args={[0.035, 0.05, 0.42, 12]} />
          <meshStandardMaterial color="#EBCB91" metalness={0.9} roughness={0.25} />
        </mesh>
      </group>
    </group>
  );
}

function StoneLantern({ s = 1 }: { s?: number }) {
  const st = stone('#b5aac4', '#6b6080');
  const m = <meshStandardMaterial color="#cfc6dd" map={st.map} roughness={0.9} />;
  return (
    <group scale={s}>
      <mesh position={[0, 0.05, 0]}><cylinderGeometry args={[0.16, 0.2, 0.1, 6]} />{m}</mesh>
      <mesh position={[0, 0.28, 0]}><cylinderGeometry args={[0.06, 0.07, 0.38, 6]} />{m}</mesh>
      <mesh position={[0, 0.5, 0]}><boxGeometry args={[0.24, 0.06, 0.24]} />{m}</mesh>
      <mesh position={[0, 0.62, 0]}><boxGeometry args={[0.17, 0.17, 0.17]} /><meshStandardMaterial color="#ffd9a0" emissive="#ffb860" emissiveIntensity={2.2} /></mesh>
      <mesh position={[0, 0.78, 0]} rotation={[0, Math.PI / 4, 0]}><coneGeometry args={[0.26, 0.18, 4]} />{m}</mesh>
      <mesh position={[0, 0.9, 0]}><sphereGeometry args={[0.04, 8, 6]} />{m}</mesh>
    </group>
  );
}
export { StoneLantern };

export function GardenDecor() {
  const flowers = useMemo(() => {
    const r = rng(23);
    const cols = ['#F5B8D2', '#FFF1F5', '#B8A1E3', '#EBCB91', '#ff9fb8'];
    return Array.from({ length: 46 }, (_, i) => {
      const a = r() * Math.PI * 2;
      const d = 0.4 + Math.sqrt(r()) * 1.25;
      return { p: [Math.cos(a) * d, 0.1 + r() * 0.08, Math.sin(a) * d] as [number, number, number], c: cols[i % cols.length], s: 0.05 + r() * 0.05 };
    });
  }, []);
  const fRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const o = new THREE.Object3D();
    const c = new THREE.Color();
    flowers.forEach((f, i) => {
      o.position.set(...f.p);
      o.scale.setScalar(f.s);
      o.updateMatrix();
      fRef.current!.setMatrixAt(i, o.matrix);
      fRef.current!.setColorAt(i, c.set(f.c));
    });
    fRef.current!.instanceMatrix.needsUpdate = true;
    fRef.current!.instanceColor!.needsUpdate = true;
  }, [flowers]);
  return (
    <group>
      <group position={[-0.55, 0, -0.35]}><FairyTree seed={3} height={1.5} /></group>
      <group position={[0.75, 0, -0.55]}><FairyTree seed={8} height={1.05} crown="#d996c8" crown2="#f6c3d7" /></group>
      <instancedMesh ref={fRef} args={[undefined, undefined, flowers.length]}>
        <icosahedronGeometry args={[1, 0]} />
        <meshStandardMaterial emissive="#ffffff" emissiveIntensity={0.25} flatShading />
      </instancedMesh>
      <group position={[0.4, 0.05, 0.75]}><StoneLantern s={0.85} /></group>
      <pointLight position={[0.4, 0.6, 0.75]} color="#ffc070" intensity={1.6} distance={2.5} />
    </group>
  );
}

export function MuseumDecor() {
  const ms = stone('#f3ecf6', '#c9bdd8');
  const gold = <meshStandardMaterial color="#EBCB91" metalness={0.9} roughness={0.28} />;
  const marbleM = <meshStandardMaterial color="#f4eef7" map={ms.map} roughness={0.45} />;
  const columnGeo = useMemo(() => lathe([[0, 0], [0.07, 0], [0.07, 0.03], [0.05, 0.05], [0.045, 0.5], [0.05, 0.52], [0.065, 0.56], [0.065, 0.58], [0, 0.58]], 12), []);
  const domeGeo = useMemo(() => new THREE.SphereGeometry(0.62, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), []);
  useEffect(() => () => { columnGeo.dispose(); domeGeo.dispose(); }, [columnGeo, domeGeo]);
  return (
    <group>
      {[0, 1, 2].map((k) => (
        <mesh key={k} position={[0, 0.04 + k * 0.06, 0]}>
          <cylinderGeometry args={[0.95 - k * 0.08, 1.0 - k * 0.08, 0.06, 32]} />
          {marbleM}
        </mesh>
      ))}
      <mesh position={[0, 0.48, 0]}>
        <cylinderGeometry args={[0.55, 0.55, 0.6, 24]} />
        <meshStandardMaterial color="#e2d6ec" map={ms.map} roughness={0.5} emissive="#ffcf8a" emissiveIntensity={0.15} />
      </mesh>
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return (
          <mesh key={i} geometry={columnGeo} position={[Math.cos(a) * 0.75, 0.19, Math.sin(a) * 0.75]}>
            {marbleM}
          </mesh>
        );
      })}
      <mesh position={[0, 0.8, 0]}>
        <cylinderGeometry args={[0.86, 0.86, 0.08, 32]} />
        {gold}
      </mesh>
      <mesh position={[0, 0.88, 0]}>
        <cylinderGeometry args={[0.7, 0.8, 0.1, 32]} />
        {marbleM}
      </mesh>
      <mesh geometry={domeGeo} position={[0, 0.92, 0]}>
        {gold}
      </mesh>
      <mesh position={[0, 1.6, 0]}><cylinderGeometry args={[0.08, 0.1, 0.16, 10]} />{gold}</mesh>
      <mesh position={[0, 1.74, 0]}><sphereGeometry args={[0.07, 12, 8]} /><meshBasicMaterial color="#fff1d0" toneMapped={false} /></mesh>
      {/* светящиеся окна-арки */}
      {Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2 + 0.26;
        return (
          <mesh key={i} position={[Math.cos(a) * 0.556, 0.45, Math.sin(a) * 0.556]} rotation={[0, -a + Math.PI / 2, 0]}>
            <planeGeometry args={[0.16, 0.32]} />
            <meshBasicMaterial color="#ffd9a0" toneMapped={false} />
          </mesh>
        );
      })}
      <pointLight position={[0, 0.5, 1.1]} color="#ffd9a0" intensity={2} distance={3} />
    </group>
  );
}

export function TreeDecor() {
  return (
    <group>
      <FairyTree seed={37} height={2.3} clusters={30} crown="#e98fb4" crown2="#f7b9d2" glow={0.15} />
      <pointLight position={[0, 1.6, 0.4]} color="#ffcf8a" intensity={2.4} distance={4} />
    </group>
  );
}

/** Летающие конверты вокруг дома писем. */
function FlyingLetters({ count = 4 }: { count?: number }) {
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const pt = paper();
  useFrame(({ clock }) => {
    refs.current.forEach((m, i) => {
      if (!m) return;
      const t = clock.elapsedTime * 0.45 + i * 1.7;
      m.position.set(Math.cos(t) * (0.9 + i * 0.12), 1.1 + Math.sin(t * 1.7) * 0.25 + i * 0.08, Math.sin(t) * (0.9 + i * 0.12));
      m.rotation.set(Math.sin(t * 3) * 0.4, -t, Math.sin(t * 2) * 0.3);
    });
  });
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <mesh key={i} ref={(el) => (refs.current[i] = el)}>
          <boxGeometry args={[0.2, 0.005, 0.13]} />
          <meshStandardMaterial color="#fff4e6" map={pt} emissive="#ffe0b8" emissiveIntensity={0.5} />
        </mesh>
      ))}
    </>
  );
}

export function LettersDecor() {
  const wd = wood('warm');
  const dark = wood('dark');
  const roofGeo = useMemo(() => {
    const sh = new THREE.Shape();
    sh.moveTo(-0.72, 0);
    sh.lineTo(0, 0.62);
    sh.lineTo(0.72, 0);
    sh.lineTo(0.64, 0);
    sh.lineTo(0, 0.54);
    sh.lineTo(-0.64, 0);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 1.05, bevelEnabled: false });
    g.translate(0, 0, -0.525);
    return g;
  }, []);
  const gableGeo = useMemo(() => {
    const sh = new THREE.Shape();
    sh.moveTo(-0.55, 0);
    sh.lineTo(0, 0.46);
    sh.lineTo(0.55, 0);
    return new THREE.ShapeGeometry(sh);
  }, []);
  useEffect(() => () => { roofGeo.dispose(); gableGeo.dispose(); }, [roofGeo, gableGeo]);
  const plaster = <meshStandardMaterial color="#efe0d0" roughness={0.95} />;
  const beam = <meshStandardMaterial color="#5a3a2a" map={dark.map} roughness={0.8} />;
  const win = <meshStandardMaterial color="#ffd38a" emissive="#ffb050" emissiveIntensity={2.2} />;
  const smoke = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    smoke.current?.children.forEach((c, i) => {
      const t = (clock.elapsedTime * 0.25 + i / 4) % 1;
      c.position.set(Math.sin(t * 6 + i) * 0.08, t * 0.9, 0);
      c.scale.setScalar(0.12 + t * 0.35);
      ((c as THREE.Sprite).material as THREE.SpriteMaterial).opacity = (1 - t) * 0.35;
    });
  });
  return (
    <group>
      {/* каменный цоколь */}
      <mesh position={[0, 0.06, 0]}><boxGeometry args={[1.18, 0.12, 1.0]} /><meshStandardMaterial color="#9a8aa8" map={stone().map} roughness={0.95} /></mesh>
      {/* стены */}
      <mesh position={[0, 0.46, 0]}><boxGeometry args={[1.1, 0.68, 0.92]} />{plaster}</mesh>
      {/* фахверк */}
      {[-0.52, 0, 0.52].map((x) => (
        <mesh key={x} position={[x, 0.46, 0.465]}><boxGeometry args={[0.05, 0.68, 0.02]} />{beam}</mesh>
      ))}
      {[0.14, 0.78].map((y) => (
        <mesh key={y} position={[0, y, 0.465]}><boxGeometry args={[1.12, 0.05, 0.02]} />{beam}</mesh>
      ))}
      <mesh geometry={gableGeo} position={[0, 0.8, 0.46]}>{plaster}</mesh>
      {/* крыша */}
      <mesh geometry={roofGeo} position={[0, 0.8, 0]}>
        <meshStandardMaterial color="#6c4f7e" map={dark.map} roughness={0.75} />
      </mesh>
      {/* окна и дверь */}
      {[-0.28, 0.28].map((x) => (
        <group key={x} position={[x, 0.5, 0.47]}>
          <mesh>{<planeGeometry args={[0.2, 0.22]} />}{win}</mesh>
          <mesh position={[0, 0, 0.005]}><boxGeometry args={[0.22, 0.02, 0.01]} />{beam}</mesh>
          <mesh position={[0, 0, 0.005]}><boxGeometry args={[0.02, 0.24, 0.01]} />{beam}</mesh>
          <mesh position={[0, -0.13, 0.02]}><boxGeometry args={[0.26, 0.03, 0.05]} />{beam}</mesh>
        </group>
      ))}
      <mesh position={[0, 0.3, 0.47]}><planeGeometry args={[0.18, 0.34]} /><meshStandardMaterial color="#6b4430" map={wd.map} /></mesh>
      <mesh position={[0.06, 0.3, 0.48]}><sphereGeometry args={[0.012, 6, 4]} /><meshStandardMaterial color="#EBCB91" metalness={1} roughness={0.3} /></mesh>
      {/* труба и дым */}
      <mesh position={[0.32, 1.25, -0.15]}><boxGeometry args={[0.16, 0.42, 0.16]} /><meshStandardMaterial color="#8a6a7a" map={stone().map} /></mesh>
      <group ref={smoke} position={[0.32, 1.5, -0.15]}>
        {Array.from({ length: 4 }, (_, i) => (
          <sprite key={i}>
            <spriteMaterial map={glowTexture()} color="#d9d0ee" transparent opacity={0.3} depthWrite={false} />
          </sprite>
        ))}
      </group>
      {/* фонарь у двери и почтовый ящик */}
      <mesh position={[0.15, 0.62, 0.52]}><boxGeometry args={[0.06, 0.08, 0.06]} />{win}</mesh>
      <group position={[0.75, 0, 0.65]}>
        <mesh position={[0, 0.2, 0]}><cylinderGeometry args={[0.015, 0.015, 0.4, 5]} />{beam}</mesh>
        <mesh position={[0, 0.42, 0]}><boxGeometry args={[0.12, 0.09, 0.18]} /><meshStandardMaterial color="#b0607a" roughness={0.5} /></mesh>
      </group>
      {/* забор */}
      {Array.from({ length: 7 }, (_, i) => (
        <mesh key={i} position={[-0.95 + i * 0.12, 0.12, 0.85 - i * 0.02]}><boxGeometry args={[0.03, 0.22, 0.03]} />{beam}</mesh>
      ))}
      <FlyingLetters />
      <pointLight position={[0, 0.5, 0.9]} color="#ffc070" intensity={2.2} distance={3} />
    </group>
  );
}
