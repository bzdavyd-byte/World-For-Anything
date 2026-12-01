import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import gsap from 'gsap';
import { Stage } from '../../scenes/Stage';
import type { SceneProps } from '../../scenes/WorldView';
import { store } from '../../lib/store';
import { audio } from '../../lib/audio';
import { Particles, glowTexture } from '../common3d';
import { NebulaSky } from '../fx';
import { Beyond, CameraPath, Portal, Ribbons, Warp, type Story } from './cinema';
import { FinalLetter } from './FinalLetter';

const lemniscate = (t: number, s: number, out: THREE.Vector3) => {
  const d = 1 + Math.sin(t) ** 2;
  return out.set((s * Math.cos(t)) / d, (s * Math.sin(t) * Math.cos(t)) / d, 0);
};

/** Частицы, которые собираются в символ бесконечности (смешивание позиций в шейдере). */
function Gathering({ st, count }: { st: { gather: number; spin: number }; count: number }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uT: { value: 0 }, uG: { value: 0 }, uTex: { value: glowTexture() }, uPix: { value: Math.min(2, window.devicePixelRatio) } },
        vertexShader: /* glsl */ `
          attribute vec3 aTarget; attribute float aSeed; uniform float uT; uniform float uG; uniform float uPix;
          varying float vS;
          void main(){
            float g = smoothstep(0.0, 1.0, clamp(uG * 1.25 - aSeed * 0.25, 0.0, 1.0));
            vec3 p = mix(position, aTarget, g);
            // бегущий поток вдоль символа
            p += vec3(sin(uT*0.7 + aSeed*40.0), cos(uT*0.5 + aSeed*30.0), sin(uT*0.4 + aSeed*20.0)) * (1.0 - g) * 1.5;
            p += vec3(0.0, 0.0, sin(uT*2.0 + aSeed*60.0) * 0.15 * g);
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = (3.0 + aSeed*4.5) * uPix * (30.0 / -mv.z) * (0.7 + 0.3*sin(uT*3.0 + aSeed*50.0));
            vS = aSeed;
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D uTex; varying float vS;
          void main(){ vec4 t = texture2D(uTex, gl_PointCoord);
            vec3 c = mix(vec3(1.0,0.83,0.55), mix(vec3(0.96,0.72,0.82), vec3(0.72,0.63,0.89), vS), 0.45);
            gl_FragColor = vec4(c, t.a);  gl_FragColor = linearToOutputTexel(vec4(pow(max(gl_FragColor.rgb, vec3(0.0)), vec3(2.2)), gl_FragColor.a)); }`,
      }),
    [],
  );
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3), tgt = new Float32Array(count * 3), sd = new Float32Array(count);
    const v = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      v.setFromSphericalCoords(15 + Math.random() * 40, Math.acos(Math.random() * 2 - 1), Math.random() * Math.PI * 2);
      pos.set([v.x, v.y, v.z - 10], i * 3);
      lemniscate((i / count) * Math.PI * 2 * 3 + Math.random() * 0.05, 7, v);
      v.x += (Math.random() - 0.5) * 0.35;
      v.y += (Math.random() - 0.5) * 0.35;
      v.z += (Math.random() - 0.5) * 0.35;
      tgt.set([v.x, v.y, v.z], i * 3);
      sd[i] = Math.random();
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aTarget', new THREE.BufferAttribute(tgt, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(sd, 1));
    return g;
  }, [count]);
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  const ref = useRef<THREE.Points>(null);
  useFrame((_, dt) => {
    mat.uniforms.uT.value += dt;
    mat.uniforms.uG.value = st.gather;
    ref.current!.rotation.y = Math.sin(mat.uniforms.uT.value * 0.2) * 0.25 * st.gather;
  });
  return <points ref={ref} geometry={geo} material={mat} frustumCulled={false} />;
}

function Stars({ st, quality }: { st: { stars: number }; quality: SceneProps['quality'] }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => (ref.current!.rotation.z += dt * 0.02 * (1 + st.stars * 6)));
  return (
    <group ref={ref}>
      <Particles count={quality === 'high' ? 3000 : 1400} colors={['#FFF1F5', '#D6E5FF', '#EBCB91', '#F5B8D2']} size={[2, 6]} drift={0} spawn={(_, o) => o.set((Math.random() - 0.5) * 160, (Math.random() - 0.5) * 120, -Math.random() * 160 + 20)} />
    </group>
  );
}

export default function Infinity3D({ quality, reduced }: SceneProps) {
  const st = useMemo<Story & { spin: number }>(() => ({ stars: 0, gather: 0, ribbons: 0, portal: 0, fly: 0, spin: 0, space: 0 }), []);
  const [letter, setLetter] = useState(false);
  useEffect(() => {
    store.setInfinitySeen();
    if (reduced) {
      Object.assign(st, { stars: 1, gather: 1, ribbons: 1, portal: 1, fly: 1, space: 1 });
      setLetter(true);
      return;
    }
    const tl = gsap.timeline();
    tl.to(st, { stars: 1, duration: 3, ease: 'sine.inOut' })
      .to(st, { gather: 1, duration: 5, ease: 'power2.inOut' }, 1)
      .to(st, { ribbons: 1, duration: 2, ease: 'sine.out' }, '-=1.2')
      .call(() => audio.chime('magic'))
      .to(st, { portal: 1, duration: 2.2, ease: 'back.out(1.4)' }, '+=0.4')
      .to(st, { fly: 1, duration: 6.5, ease: 'power2.inOut' }, '+=0.6')
      .to(st, { space: 1, duration: 2.5, ease: 'sine.out' }, '-=2.2')
      .call(() => setLetter(true), [], '-=0.6');
    return () => {
      tl.kill();
    };
  }, [st, reduced]);
  return (
    <div className="flat" data-testid="infinity-3d">
      <Stage quality={quality} label="Бесконечность" camera={{ fov: 55, position: [0, 0, 26], far: 700 }} background="#07061a" bloom={{ strength: 0.65, radius: 0.6, threshold: 0.85, vignette: 0.55, warmth: 0.7 }}>
        <NebulaSky quality={quality} radius={300} colors={['#a070e0', '#ff9ac8', '#5a60d0', '#ffcf80']} base={['#05031a', '#1a0f3a']} milky={1.4} intensity={1.6} />
        <Stars st={st} quality={quality} />
        <Warp st={st} quality={quality} />
        <Gathering st={st} count={quality === 'high' ? 6000 : 2600} />
        <Ribbons st={st} />
        <Portal st={st} />
        <Beyond st={st} quality={quality} />
        <CameraPath st={st} />
      </Stage>
      <FinalLetter show={letter} />
      {!letter && (
        <button className="btn ghost" style={{ position: 'absolute', right: 'calc(12px + var(--sar))', bottom: 'calc(16px + var(--sab))', zIndex: 22 }} onClick={() => setLetter(true)}>
          Сразу к письму
        </button>
      )}
    </div>
  );
}
