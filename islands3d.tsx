/* Процедурные парящие острова и их архитектура (используются на карте). */
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { rng } from '../lib/rng';

export function useRockGeometry(seed: number, radius = 1.6, depth = 2.6) {
  const geo = useMemo(() => {
    const r = rng(seed);
    const g = new THREE.ConeGeometry(radius, depth, 10, 5, false);
    g.rotateX(Math.PI);
    g.translate(0, -depth / 2, 0);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const col = new Float32Array(pos.count * 3);
    const top = new THREE.Color('#6d5a8e');
    const bot = new THREE.Color('#231a3d');
    const c = new THREE.Color();
    // одинаковые вершины должны смещаться одинаково — ключ по координатам
    const offs = new Map<string, number>();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const key = `${x.toFixed(3)}|${y.toFixed(3)}|${z.toFixed(3)}`;
      if (!offs.has(key)) offs.set(key, 0.78 + r() * 0.42);
      const k = y > -0.01 ? 1 : offs.get(key)!;
      pos.setXYZ(i, x * k, y * (0.9 + (k - 0.8) * 0.3), z * k);
      const t = THREE.MathUtils.clamp(-y / depth, 0, 1);
      c.copy(top).lerp(bot, Math.pow(t, 0.7));
      col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }, [seed, radius, depth]);
  useEffect(() => () => geo.dispose(), [geo]);
  return geo;
}

export function IslandBase({ seed, hot, grass = '#7fb59c', radius = 1.6 }: { seed: number; hot: boolean; grass?: string; radius?: number }) {
  const rock = useRockGeometry(seed, radius);
  return (
    <group>
      <mesh geometry={rock}>
        <meshStandardMaterial vertexColors flatShading roughness={0.95} emissive="#3a2a66" emissiveIntensity={hot ? 0.5 : 0.15} />
      </mesh>
      <mesh position={[0, 0.06, 0]}>
        <cylinderGeometry args={[radius * 1.02, radius * 0.98, 0.16, 20]} />
        <meshStandardMaterial color={grass} roughness={0.9} emissive={grass} emissiveIntensity={hot ? 0.35 : 0.08} />
      </mesh>
    </group>
  );
}

const crystalColors = ['#D6E5FF', '#B8A1E3', '#F5B8D2', '#FFF1F5'];
export function StarsDecor() {
  const items = useMemo(() => {
    const r = rng(11);
    return Array.from({ length: 7 }, (_, i) => ({
      p: [(r() - 0.5) * 1.6, 0, (r() - 0.5) * 1.6] as [number, number, number],
      h: i === 0 ? 1.9 : 0.5 + r() * 1.0,
      rot: (r() - 0.5) * 0.5,
      c: crystalColors[i % 4],
    }));
  }, []);
  return (
    <group position={[0, 0.14, 0]}>
      {items.map((it, i) => (
        <mesh key={i} position={[i === 0 ? 0 : it.p[0], it.h * 0.5, i === 0 ? 0 : it.p[2]]} rotation={[it.rot, i, it.rot * 0.6]} scale={[0.22 + (i === 0 ? 0.1 : 0), it.h * 0.5, 0.22 + (i === 0 ? 0.1 : 0)]}>
          <octahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color={it.c} emissive={it.c} emissiveIntensity={0.9} transparent opacity={0.88} roughness={0.15} metalness={0.1} flatShading />
        </mesh>
      ))}
    </group>
  );
}

export function GardenDecor() {
  const flowers = useMemo(() => {
    const r = rng(23);
    const cols = ['#F5B8D2', '#FFF1F5', '#B8A1E3', '#EBCB91', '#ff9fb8'];
    return Array.from({ length: 28 }, (_, i) => {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * 1.35;
      return { p: [Math.cos(a) * d, 0.2 + r() * 0.15, Math.sin(a) * d] as [number, number, number], c: cols[i % cols.length], s: 0.08 + r() * 0.08 };
    });
  }, []);
  return (
    <group position={[0, 0.14, 0]}>
      {flowers.map((f, i) => (
        <mesh key={i} position={f.p} scale={f.s}>
          <icosahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color={f.c} emissive={f.c} emissiveIntensity={0.6} flatShading />
        </mesh>
      ))}
      {[[-0.9, 0.6], [0.8, -0.7]].map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.45, 0]}>
            <cylinderGeometry args={[0.025, 0.035, 0.9, 6]} />
            <meshStandardMaterial color="#3a2e4f" />
          </mesh>
          <mesh position={[0, 0.95, 0]}>
            <sphereGeometry args={[0.09, 12, 8]} />
            <meshBasicMaterial color="#ffd9a0" />
          </mesh>
          <pointLight position={[0, 0.95, 0]} color="#ffcf8a" intensity={1.2} distance={2.4} />
        </group>
      ))}
    </group>
  );
}

export function MuseumDecor() {
  const cols = useMemo(() => Array.from({ length: 8 }, (_, i) => i), []);
  return (
    <group position={[0, 0.14, 0]}>
      <mesh position={[0, 0.1, 0]}>
        <boxGeometry args={[1.9, 0.2, 1.3]} />
        <meshStandardMaterial color="#e9dfe9" roughness={0.6} />
      </mesh>
      {cols.map((i) => {
        const x = -0.8 + (i % 4) * 0.533;
        const z = i < 4 ? 0.5 : -0.5;
        return (
          <mesh key={i} position={[x, 0.65, z]}>
            <cylinderGeometry args={[0.07, 0.08, 0.9, 10]} />
            <meshStandardMaterial color="#fff1f5" roughness={0.5} />
          </mesh>
        );
      })}
      <mesh position={[0, 0.55, 0]}>
        <boxGeometry args={[1.3, 0.9, 0.8]} />
        <meshStandardMaterial color="#d7c8e8" emissive="#EBCB91" emissiveIntensity={0.35} />
      </mesh>
      <mesh position={[0, 1.18, 0]}>
        <boxGeometry args={[2.0, 0.12, 1.4]} />
        <meshStandardMaterial color="#EBCB91" emissive="#a07a3c" emissiveIntensity={0.5} roughness={0.5} />
      </mesh>
      <mesh position={[0, 1.42, 0]} rotation={[0, Math.PI / 4, 0]} scale={[1.4, 0.4, 1]}>
        <coneGeometry args={[1.0, 0.9, 4]} />
        <meshStandardMaterial color="#f0d39c" emissive="#a07a3c" emissiveIntensity={0.5} roughness={0.5} flatShading />
      </mesh>
      <pointLight position={[0, 0.6, 0.9]} color="#ffd9a0" intensity={1.4} distance={3} />
    </group>
  );
}

export function TreeDecor({ season = 0 }: { season?: number }) {
  const canopy = useMemo(() => {
    const r = rng(37);
    return Array.from({ length: 9 }, () => ({
      p: [(r() - 0.5) * 1.5, 1.7 + r() * 0.8, (r() - 0.5) * 1.5] as [number, number, number],
      s: 0.45 + r() * 0.35,
    }));
  }, []);
  const leaf = ['#f2a7c3', '#9fd8bf', '#e9b46c', '#e8f1ff'][season];
  return (
    <group position={[0, 0.14, 0]}>
      <mesh position={[0, 0.75, 0]}>
        <cylinderGeometry args={[0.12, 0.28, 1.6, 8]} />
        <meshStandardMaterial color="#5c4466" roughness={0.9} flatShading />
      </mesh>
      {canopy.map((c, i) => (
        <mesh key={i} position={c.p} scale={c.s}>
          <icosahedronGeometry args={[1, 1]} />
          <meshStandardMaterial color={leaf} emissive={leaf} emissiveIntensity={0.35} roughness={0.8} flatShading />
        </mesh>
      ))}
    </group>
  );
}

export function LettersDecor() {
  return (
    <group position={[0, 0.14, 0]}>
      <mesh position={[0, 0.45, 0]}>
        <boxGeometry args={[1.2, 0.9, 1.0]} />
        <meshStandardMaterial color="#a77f6b" roughness={0.85} />
      </mesh>
      <mesh position={[0, 1.15, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[1.0, 0.7, 4]} />
        <meshStandardMaterial color="#6c4f7e" roughness={0.8} flatShading />
      </mesh>
      <mesh position={[0.3, 1.3, -0.15]}>
        <boxGeometry args={[0.16, 0.4, 0.16]} />
        <meshStandardMaterial color="#5a4357" />
      </mesh>
      {[-0.28, 0.28].map((x) => (
        <mesh key={x} position={[x, 0.5, 0.505]}>
          <planeGeometry args={[0.26, 0.28]} />
          <meshBasicMaterial color="#ffd38a" />
        </mesh>
      ))}
      <pointLight position={[0, 0.5, 0.8]} color="#ffc070" intensity={1.6} distance={3} />
    </group>
  );
}
