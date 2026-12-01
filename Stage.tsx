import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';

export interface CamOpts { fov?: number; near?: number; far?: number; position?: [number, number, number] }
import * as THREE from 'three';
import { markWebglBroken } from './guards';
import type { Quality } from '../types';

function usePageVisible() {
  const [v, setV] = useState(!document.hidden);
  useEffect(() => {
    const f = () => setV(!document.hidden);
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
  }, []);
  return v;
}

export function Stage({
  quality,
  children,
  camera,
  background = '#100D24',
  label,
}: {
  quality: Quality;
  children: ReactNode;
  camera?: CamOpts;
  background?: string;
  label: string;
}) {
  const visible = usePageVisible();
  // при размонтировании R3F сам вызывает forceContextLoss — это не авария
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  return (
    <div className="stage" aria-label={label} role="img">
      <Canvas
        dpr={quality === 'high' ? [1, 2] : [1, 1.5]}
        frameloop={visible ? 'always' : 'never'}
        camera={{ fov: 50, near: 0.1, far: 400, position: [0, 0, 10], ...camera }}
        gl={{ antialias: quality === 'high', powerPreference: 'high-performance', alpha: false, stencil: false }}
        onCreated={({ gl, scene }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.05;
          gl.outputColorSpace = THREE.SRGBColorSpace;
          scene.background = new THREE.Color(background);
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            if (!alive.current) return;
            e.preventDefault();
            markWebglBroken();
          });
        }}
      >
        <Suspense fallback={null}>{children}</Suspense>
      </Canvas>
    </div>
  );
}

