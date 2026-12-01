/* Кинематографические эффекты и общие атмосферные элементы 3D-сцен. */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { store } from '../lib/store';
import { ui } from '../lib/ui';
import { cloud } from './textures';
import { rng } from '../lib/rng';

export interface BloomOpts { strength?: number; radius?: number; threshold?: number; vignette?: number; warmth?: number }

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uVig: { value: 0.35 }, uWarm: { value: 0.0 }, uTime: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uVig; uniform float uWarm; uniform float uTime; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + uTime) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 d = vUv - 0.5;
      float v = smoothstep(0.85, 0.2, length(d * vec2(1.1, 1.0)));
      c.rgb *= mix(1.0, v, uVig);
      // мягкое тонирование: тени в лаванду, света — в тёплое золото
      float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
      c.rgb += mix(vec3(0.010, 0.004, 0.022), vec3(0.03, 0.018, 0.0) * uWarm, smoothstep(0.1, 0.8, l));
      c.rgb += (h(vUv * 731.0) - 0.5) * 0.012;
      gl_FragColor = c;
    }`,
};

/** Bloom + виньетка + цветокоррекция. Подключается только в режиме High и только если эффекты включены. */
export function PostFX({ strength = 0.75, radius = 0.55, threshold = 0.82, vignette = 0.4, warmth = 0.5 }: BloomOpts) {
  const { gl, scene, camera, size } = useThree();
  const { composer, grade } = useMemo(() => {
    const c = new EffectComposer(gl);
    c.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(size.width / 2, size.height / 2), strength, radius, threshold);
    c.addPass(bloom);
    const grade = new ShaderPass(GradeShader);
    c.addPass(grade);
    c.addPass(new OutputPass());
    return { composer: c, grade };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene, camera]);
  useEffect(() => {
    grade.uniforms.uVig.value = vignette;
    grade.uniforms.uWarm.value = warmth;
  }, [grade, vignette, warmth]);
  useEffect(() => {
    composer.setPixelRatio(Math.min(gl.getPixelRatio(), 1.5));
    composer.setSize(size.width, size.height);
  }, [composer, gl, size]);
  useEffect(() => () => composer.dispose(), [composer]);
  useFrame((_, dt) => {
    grade.uniforms.uTime.value = (grade.uniforms.uTime.value + dt) % 100;
    composer.render(dt);
  }, 1);
  return null;
}

/** Мягкое окружение для отражений на металле, стекле и лаке. */
export function Env({ intensity = 0.6 }: { intensity?: number }) {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const tex = pm.fromScene(room, 0.04).texture;
    scene.environment = tex;
    (scene as THREE.Scene & { environmentIntensity?: number }).environmentIntensity = intensity;
    return () => {
      scene.environment = null;
      tex.dispose();
      pm.dispose();
      room.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        (m.material as THREE.Material | undefined)?.dispose?.();
      });
    };
  }, [gl, scene, intensity]);
  return null;
}

/**
 * Авто-качество: если в режиме «Авто» FPS долго держится низким — снижаем графику
 * (High → Medium → лёгкая 2D). Ручной выбор пользователя не трогаем.
 */
export function FpsGuard() {
  const acc = useRef({ t: 0, frames: 0, warm: 0, bad: 0 });
  useFrame((_, dt) => {
    const s = store.get().settings;
    if (!s.qualityAuto || document.hidden) return;
    const a = acc.current;
    a.warm += dt;
    if (a.warm < 4) return; // даём сцене прогреться
    a.t += dt;
    a.frames++;
    if (a.t < 2) return;
    const fps = a.frames / a.t;
    a.t = 0;
    a.frames = 0;
    a.bad = fps < (s.quality === 'high' ? 32 : 22) ? a.bad + 1 : 0;
    if (a.bad >= 2) {
      a.bad = 0;
      a.warm = 0;
      const next = s.quality === 'high' ? 'medium' : 'low';
      store.setSettings({ quality: next });
      ui.toast(next === 'medium' ? 'Графика упрощена для плавности' : 'Включена облегчённая версия для плавности');
    }
  });
  return null;
}

/* ───────────── облака ───────────── */

const cloudVert = /* glsl */ `
  attribute vec3 aOffset; attribute vec2 aScale; attribute float aSeed; attribute vec3 aTint;
  uniform float uTime; varying vec2 vUv; varying float vSeed; varying vec3 vTint; varying float vFade;
  void main(){
    vUv = uv; vSeed = aSeed; vTint = aTint;
    vec3 off = aOffset;
    off.x += sin(uTime * 0.03 + aSeed * 10.0) * 2.0 + uTime * 0.15 * (0.5 + aSeed);
    off.x = mod(off.x + 140.0, 280.0) - 140.0;
    vec4 mv = modelViewMatrix * vec4(off, 1.0);
    mv.xy += position.xy * aScale;
    vFade = smoothstep(4.0, 18.0, -mv.z);
    gl_Position = projectionMatrix * mv;
  }`;
const cloudFrag = /* glsl */ `
  uniform sampler2D uTex; uniform float uOpacity; uniform vec3 uLight; uniform vec3 uShadow;
  varying vec2 vUv; varying float vSeed; varying vec3 vTint; varying float vFade;
  void main(){
    vec2 uv = vUv; if (vSeed > 0.5) uv.x = 1.0 - uv.x;
    vec4 t = texture2D(uTex, uv);
    vec3 c = mix(uShadow, uLight, t.r * (0.4 + 0.6 * vUv.y)) * vTint;
    float a = t.a * uOpacity * vFade;
    if (a < 0.01) discard;
    gl_FragColor = vec4(c, a);
   gl_FragColor = linearToOutputTexel(vec4(pow(max(gl_FragColor.rgb, vec3(0.0)), vec3(2.2)), gl_FragColor.a)); }`;

/** Слой облаков: билборды одним draw call. Облака медленно дрейфуют. */
export function Clouds({ count, area, y, yJitter = 2, size = [6, 12], light = '#f6dff0', shadow = '#6a5a9a', opacity = 0.85, seed = 3, avoid = 0 }: {
  count: number; area: number; y: number; yJitter?: number; size?: [number, number]; light?: string; shadow?: string; opacity?: number; seed?: number; avoid?: number;
}) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: { value: 0 }, uTex: { value: cloud(seed) }, uOpacity: { value: opacity }, uLight: { value: new THREE.Color(light) }, uShadow: { value: new THREE.Color(shadow) } },
        vertexShader: cloudVert,
        fragmentShader: cloudFrag,
      }),
    [seed, opacity, light, shadow],
  );
  const geo = useMemo(() => {
    const base = new THREE.PlaneGeometry(1, 0.6);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.attributes.position = base.attributes.position;
    g.attributes.uv = base.attributes.uv;
    const r = rng(seed * 31);
    const off = new Float32Array(count * 3), sc = new Float32Array(count * 2), sd = new Float32Array(count), tint = new Float32Array(count * 3);
    const tints = [new THREE.Color('#ffffff'), new THREE.Color('#ffe6f2'), new THREE.Color('#e8e2ff')];
    for (let i = 0; i < count; i++) {
      let x = 0, z = 0;
      do {
        x = (r() - 0.5) * area;
        z = (r() - 0.5) * area;
      } while (Math.hypot(x, z) < avoid);
      off.set([x, y + (r() - 0.5) * yJitter, z], i * 3);
      const s = size[0] + r() * (size[1] - size[0]);
      sc.set([s, s * (0.8 + r() * 0.4)], i * 2);
      sd[i] = r();
      const t = tints[i % 3];
      tint.set([t.r, t.g, t.b], i * 3);
    }
    g.setAttribute('aOffset', new THREE.InstancedBufferAttribute(off, 3));
    g.setAttribute('aScale', new THREE.InstancedBufferAttribute(sc, 2));
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(sd, 1));
    g.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
    g.instanceCount = count;
    return g;
  }, [count, area, y, yJitter, size, seed, avoid]);
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  useFrame((_, dt) => (mat.uniforms.uTime.value += dt));
  return <mesh geometry={geo} material={mat} frustumCulled={false} renderOrder={2} />;
}

/* ───────────── водопад ───────────── */

export function Waterfall({ position, rotation = 0, width = 0.5, height = 4, color = '#bcd6ff' }: { position: [number, number, number]; rotation?: number; width?: number; height?: number; color?: string }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; vec3 p = position; p.z += (1.0-uv.y)*(1.0-uv.y)*0.35; gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.0);} ',
        fragmentShader: `uniform float uTime; uniform vec3 uColor; varying vec2 vUv;
          float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)))*43758.5); }
          void main(){
            float cols = floor(vUv.x * 9.0);
            float sp = 0.8 + h(vec2(cols, 2.0)) * 0.8;
            float s = fract(vUv.y * 2.5 + uTime * sp + h(vec2(cols, 5.0)));
            float streak = smoothstep(0.5, 0.0, abs(fract(vUv.x * 9.0) - 0.5)) * (0.4 + 0.6 * s);
            float edge = smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x);
            float fade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.95, vUv.y);
            vec3 c = mix(uColor, vec3(1.0), streak * 0.8);
            gl_FragColor = vec4(c, (0.18 + streak * 0.45) * edge * fade);
           gl_FragColor = linearToOutputTexel(vec4(pow(max(gl_FragColor.rgb, vec3(0.0)), vec3(2.2)), gl_FragColor.a)); }`,
      }),
    [color],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame((_, dt) => (mat.uniforms.uTime.value += dt));
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <mesh material={mat} position={[0, -height / 2, 0]}>
        <planeGeometry args={[width, height, 1, 10]} />
      </mesh>
    </group>
  );
}

/* ───────────── объёмное небо-туманность ───────────── */

export const NEBULA_GLSL = /* glsl */ `
  float hash3(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float vnoise(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
    return mix(mix(mix(hash3(i+vec3(0,0,0)),hash3(i+vec3(1,0,0)),f.x), mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x), mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z); }
  float fbm(vec3 p, int oct){ float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++){ if (i >= oct) break; s += a*vnoise(p); p = p*2.02 + 3.1; a *= 0.5; } return s; }
`;

/**
 * Небесная сфера с объёмными туманностями: доменное искажение fbm, пылевые прожилки, Млечный Путь.
 * На medium — меньше октав.
 */
export function NebulaSky({ quality, radius = 190, colors = ['#b8a1e3', '#f5b8d2', '#6a73c9', '#ebcb91'], base = ['#07061a', '#130f33'], milky = 1, intensity = 1 }: {
  quality: 'high' | 'medium' | 'low'; radius?: number; colors?: string[]; base?: [string, string]; milky?: number; intensity?: number;
}) {
  const oct = quality === 'high' ? 5 : 3;
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          c0: { value: new THREE.Color(colors[0]) }, c1: { value: new THREE.Color(colors[1]) }, c2: { value: new THREE.Color(colors[2]) }, c3: { value: new THREE.Color(colors[3]) },
          b0: { value: new THREE.Color(base[0]) }, b1: { value: new THREE.Color(base[1]) },
          uMilky: { value: milky }, uInt: { value: intensity },
        },
        vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: `${NEBULA_GLSL}
          uniform float uTime; uniform vec3 c0, c1, c2, c3, b0, b1; uniform float uMilky, uInt; varying vec3 vD;
          void main(){
            vec3 d = normalize(vD);
            vec3 col = mix(b0, b1, smoothstep(-0.3, 0.9, d.y));
            vec3 q = d * 2.2;
            vec3 w = vec3(fbm(q + uTime*0.004, ${oct}), fbm(q + 5.2, ${oct}), fbm(q + 9.1, ${oct}));
            float n = fbm(q + w * 1.8, ${oct});
            float n2 = fbm(q * 1.7 + w * 2.5 + 11.0, ${oct});
            vec3 neb = mix(c0, c1, smoothstep(0.35, 0.75, n2));
            neb = mix(neb, c2, smoothstep(0.55, 0.85, w.x));
            float dens = smoothstep(0.48, 0.88, n);
            float dust = smoothstep(0.55, 0.7, fbm(q * 3.0 + w * 3.0, ${oct}));
            col += neb * dens * (0.55 - dust * 0.3) * uInt;
            col += c3 * pow(dens, 3.0) * 0.35 * uInt;
            // Млечный Путь — полоса вдоль наклонного большого круга
            vec3 axis = normalize(vec3(0.35, 0.85, -0.4));
            float band = exp(-pow(dot(d, axis) * 4.2, 2.0));
            float mw = fbm(d * 7.0 + w, ${oct});
            col += mix(c1, vec3(1.0, 0.95, 0.9), 0.5) * band * smoothstep(0.35, 0.8, mw) * 0.35 * uMilky;
            col -= band * smoothstep(0.55, 0.75, fbm(d * 11.0 + 4.0, ${oct})) * 0.08 * uMilky;
            gl_FragColor = vec4(max(col, 0.0), 1.0);
           gl_FragColor = linearToOutputTexel(vec4(pow(max(gl_FragColor.rgb, vec3(0.0)), vec3(2.2)), gl_FragColor.a)); }`,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [oct, milky, intensity, colors.join(), base.join()],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame((_, dt) => (mat.uniforms.uTime.value += dt));
  return (
    <mesh material={mat} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[radius, 48, 24]} />
    </mesh>
  );
}

/** Удобный хук: включены ли тяжёлые эффекты. */
export function useFxOn(quality: 'high' | 'medium' | 'low') {
  return quality === 'high' && store.get().settings.postfx !== false;
}
