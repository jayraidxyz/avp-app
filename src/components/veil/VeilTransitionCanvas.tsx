import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { useEnvironment } from '../../context/EnvironmentContext';
import { CrownIcon } from '../ui/CrownIcon';

const VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision mediump float;
  varying vec2 vUv;

  uniform float uProgress;
  uniform float uDirection;
  uniform float uTime;
  uniform vec3 uAccent;

  float waveNoise(vec2 p) {
    return sin(p.x * 7.0 + uTime * 2.2) * 0.045
         + sin(p.y * 11.0 - uTime * 3.1) * 0.035
         + cos((p.x + p.y) * 9.0 + uTime * 1.7) * 0.02;
  }

  void main() {
    float coord = uDirection >= 0.0 ? vUv.x : (1.0 - vUv.x);
    float organic = waveNoise(vUv);

    float alpha = 0.0;
    float edgeGlow = 0.0;

    if (uProgress <= 1.0) {
      // Phase 1: Veil sweeps IN from active edge across full viewport
      float front = uProgress * 1.24 - 0.12 + organic;
      alpha = 1.0 - smoothstep(front - 0.09, front + 0.03, coord);
      float band = exp(-pow((coord - front) * 14.0, 2.0));
      edgeGlow = band * smoothstep(0.02, 0.25, uProgress);
    } else {
      // Phase 2: Veil sweeps OUT continuing across screen to reveal destination
      float exitP = uProgress - 1.0;
      float trail = exitP * 1.24 - 0.12 + organic;
      alpha = smoothstep(trail - 0.03, trail + 0.09, coord);
      float band = exp(-pow((coord - trail) * 14.0, 2.0));
      edgeGlow = band * (1.0 - smoothstep(0.75, 1.0, exitP));
    }

    vec3 baseObsidian = vec3(0.024, 0.024, 0.031);
    vec3 color = mix(baseObsidian, uAccent, clamp(edgeGlow * 0.92, 0.0, 1.0));
    float finalAlpha = clamp(alpha + edgeGlow * 0.45, 0.0, 1.0);

    gl_FragColor = vec4(color, finalAlpha);
  }
`;

const COLOR_AVP = new THREE.Color(0xe06c47);
const COLOR_LAB = new THREE.Color(0xe62b2b);
const COLOR_LANDING = new THREE.Color(0xffffff);

export const VeilTransitionCanvas: React.FC = () => {
  const { veil } = useEnvironment();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const runtimeRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.OrthographicCamera;
    material: THREE.ShaderMaterial;
    particles: THREE.Points;
    particleMaterial: THREE.PointsMaterial;
    isSoftwareGl: boolean;
    isContextLost: boolean;
    rafId: number;
    timerId: number;
  } | null>(null);

  const triggerAnimationRef = useRef<(() => void) | null>(null);

  // Initialize Three.js veil renderer once on mount
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let isSoftwareGl = false;
    try {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) {
        isSoftwareGl = true;
      } else {
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param) || '');
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      }
    } catch {
      isSoftwareGl = true;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
    camera.position.z = 1;

    const quadGeo = new THREE.PlaneGeometry(2, 2);
    const shaderMat = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uProgress: { value: 0 },
        uDirection: { value: 1 },
        uTime: { value: 0 },
        uAccent: { value: COLOR_AVP.clone() },
      },
    });
    const quadMesh = new THREE.Mesh(quadGeo, shaderMat);
    scene.add(quadMesh);

    // Subtle veil stardust band
    const count = 96;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = ((i * 73) % 200) / 100 - 1;
      positions[i * 3 + 1] = ((i * 137) % 200) / 100 - 1;
      positions[i * 3 + 2] = 0.2;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const pMat = new THREE.PointsMaterial({
      size: 0.018,
      color: 0xe06c47,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);

    const state = {
      renderer,
      scene,
      camera,
      material: shaderMat,
      particles,
      particleMaterial: pMat,
      isSoftwareGl,
      isContextLost: false,
      rafId: 0,
      timerId: 0,
    };
    runtimeRef.current = state;

    const handleResize = () => {
      renderer.setSize(window.innerWidth, window.innerHeight, false);
    };
    window.addEventListener('resize', handleResize);

    const canvasEl = renderer.domElement;
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      state.isContextLost = true;
    };
    const handleContextRestored = () => {
      state.isContextLost = false;
    };
    canvasEl.addEventListener('webglcontextlost', handleContextLost);
    canvasEl.addEventListener('webglcontextrestored', handleContextRestored);

    return () => {
      if (state.rafId) window.cancelAnimationFrame(state.rafId);
      if (state.timerId) window.clearTimeout(state.timerId);
      window.removeEventListener('resize', handleResize);
      canvasEl.removeEventListener('webglcontextlost', handleContextLost);
      canvasEl.removeEventListener('webglcontextrestored', handleContextRestored);
      quadGeo.dispose();
      shaderMat.dispose();
      pGeo.dispose();
      pMat.dispose();
      renderer.dispose();
      if (canvasEl.parentNode === container) {
        container.removeChild(canvasEl);
      }
      runtimeRef.current = null;
    };
  }, []);

  // Run veil sweep animation on transition trigger (on-demand only; stops at rest)
  useEffect(() => {
    const rt = runtimeRef.current;
    if (!veil.active || !rt || rt.isContextLost) return;

    if (rt.rafId) window.cancelAnimationFrame(rt.rafId);
    if (rt.timerId) window.clearTimeout(rt.timerId);

    const isAvp = veil.target === 'avp';
    const isLab = veil.target === 'lab';
    const targetColor = isAvp ? COLOR_AVP : isLab ? COLOR_LAB : COLOR_LANDING;
    rt.material.uniforms.uAccent.value.copy(targetColor);
    rt.material.uniforms.uDirection.value = veil.direction === 'to-avp' ? 1.0 : -1.0;
    rt.particleMaterial.color.copy(targetColor);

    const startTime = performance.now();
    const totalDuration = 880;
    let disposed = false;

    function afterDraw(cb: () => void) {
      if (!rt) return;
      const gl = rt.renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed || !rt) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            rt.timerId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            rt.timerId = window.setTimeout(cb, 16);
          }
        };
        rt.timerId = window.setTimeout(poll, 5);
      } else {
        rt.timerId = window.setTimeout(cb, 24);
      }
    }

    function step(now: number) {
      if (disposed || !rt || rt.isContextLost) return;
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / totalDuration);
      const progress = t * 2.0; // 0..1 sweep in, 1..2 sweep out

      rt.material.uniforms.uProgress.value = progress;
      rt.material.uniforms.uTime.value = elapsed / 1000;

      const bell = Math.sin(t * Math.PI);
      rt.particleMaterial.opacity = bell * 0.72;
      rt.particles.position.x = (veil.direction === 'to-avp' ? 1 : -1) * (t - 0.5) * 0.35;

      rt.renderer.render(rt.scene, rt.camera);

      if (t < 1) {
        if (rt.isSoftwareGl) {
          afterDraw(() => {
            if (!disposed && rt) rt.rafId = window.requestAnimationFrame(step);
          });
        } else {
          rt.rafId = window.requestAnimationFrame(step);
        }
      }
    }

    rt.rafId = window.requestAnimationFrame(step);

    return () => {
      disposed = true;
      if (rt.rafId) window.cancelAnimationFrame(rt.rafId);
      if (rt.timerId) window.clearTimeout(rt.timerId);
    };
  }, [veil.active, veil.nonce, veil.direction, veil.target]);

  triggerAnimationRef.current = null;

  const isAvp = veil.target === 'avp';
  const accentText = isAvp ? 'text-[#E06C47]' : veil.target === 'lab' ? 'text-[#E62B2B]' : 'text-white';
  const ringBorder = isAvp
    ? 'border-[#E06C47]/60'
    : veil.target === 'lab'
      ? 'border-[#E62B2B]/60'
      : 'border-white/35';

  return (
    <div
      aria-hidden={!veil.active}
      className={`fixed inset-0 z-[100] transition-opacity duration-150 ${
        veil.active ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
    >
      {/* Three.js WebGL Veil Layer */}
      <div ref={mountRef} className="absolute inset-0" />

      {/* Fallback veil curtain if WebGL unavailable */}
      {webglFailed && veil.active && (
        <div
          className="absolute inset-0"
          style={{
            background: isAvp
              ? 'radial-gradient(circle at 35% 50%, rgba(224,108,71,0.34), #060608 70%)'
              : 'radial-gradient(circle at 65% 50%, rgba(230,43,43,0.34), #050507 70%)',
          }}
        />
      )}

      {/* Centered Crest Emblem Signal During Peak Veil */}
      {veil.active && (
        <div className="relative z-10 h-full w-full flex flex-col items-center justify-center px-6 text-center select-none">
          <div
            className={`w-16 h-16 rounded-full bg-[#09090B] border-2 ${ringBorder} flex items-center justify-center mb-4`}
          >
            <CrownIcon
              className={`w-7 h-7 ${isAvp ? 'stroke-[#E06C47]' : 'stroke-[#E62B2B]'}`}
            />
          </div>
          <p className={`font-mono-handle text-xs uppercase tracking-[0.22em] ${accentText}`}>
            {veil.target === 'avp'
              ? 'Primary Production Environment'
              : veil.target === 'lab'
                ? 'Experimental Companion Sandbox'
                : 'Brand Overview'}
          </p>
          <p className="font-jakarta font-bold text-2xl sm:text-3xl text-white mt-1.5">
            {veil.label}
          </p>
        </div>
      )}
    </div>
  );
};
