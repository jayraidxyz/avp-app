import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { CrossoverSide } from '../types';

interface CrossoverSceneProps {
  activeSide: CrossoverSide;
  flashNonce: number;
  reducedMotion?: boolean;
}

const COLOR_TOX = new THREE.Color(0xe62b2b);
const COLOR_AVP = new THREE.Color(0xe06c47);
const TEMP_COLOR = new THREE.Color();

export const CrossoverScene: React.FC<CrossoverSceneProps> = ({
  activeSide,
  flashNonce,
  reducedMotion = false,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const activeSideRef = useRef<CrossoverSide>(activeSide);
  const reducedMotionRef = useRef<boolean>(reducedMotion);
  const shockTriggerRef = useRef<{ progress: number; side: CrossoverSide }>({
    progress: 1,
    side: activeSide,
  });

  const [webglUnsupported, setWebglUnsupported] = useState(false);

  useEffect(() => {
    activeSideRef.current = activeSide;
  }, [activeSide]);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    if (flashNonce > 0 && !reducedMotionRef.current) {
      shockTriggerRef.current.progress = 0;
      shockTriggerRef.current.side = activeSide;
    }
  }, [flashNonce, activeSide]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnsupported(true);
      return;
    }

    const gl = renderer.getContext();
    let isSoftwareGL = false;
    try {
      const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
      const rendererName = debugExt
        ? String(gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL) || '')
        : String(gl.getParameter(gl.RENDERER) || '');
      isSoftwareGL = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererName);
    } catch {
      isSoftwareGL = false;
    }

    const getSize = () => ({
      width: Math.max(1, container.clientWidth || window.innerWidth),
      height: Math.max(1, container.clientHeight || window.innerHeight),
    });

    const initialSize = getSize();
    renderer.setPixelRatio(isSoftwareGL ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initialSize.width, initialSize.height, false);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      48,
      initialSize.width / initialSize.height,
      0.1,
      100,
    );
    camera.position.set(0, 0, 7.2);

    const rigGroup = new THREE.Group();
    scene.add(rigGroup);

    // 1. Particle sphere (crimson to orange gradient)
    const particleCount = isSoftwareGL ? 380 : 900;
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    for (let i = 0; i < particleCount; i += 1) {
      const y = 1 - (i / Math.max(1, particleCount - 1)) * 2;
      const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * i;
      const radialJitter = 2.65 + (i % 7) * 0.08;

      const x = Math.cos(theta) * radiusAtY * radialJitter;
      const py = y * radialJitter;
      const z = Math.sin(theta) * radiusAtY * radialJitter;

      positions[i * 3] = x;
      positions[i * 3 + 1] = py;
      positions[i * 3 + 2] = z;

      const t = THREE.MathUtils.clamp((x / radialJitter + 1) * 0.5, 0, 1);
      TEMP_COLOR.copy(COLOR_TOX).lerp(COLOR_AVP, t);
      colors[i * 3] = TEMP_COLOR.r;
      colors[i * 3 + 1] = TEMP_COLOR.g;
      colors[i * 3 + 2] = TEMP_COLOR.b;
    }

    const particlesGeometry = new THREE.BufferGeometry();
    particlesGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    particlesGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const particlesMaterial = new THREE.PointsMaterial({
      size: isSoftwareGL ? 0.052 : 0.04,
      vertexColors: true,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const particleSphere = new THREE.Points(particlesGeometry, particlesMaterial);
    rigGroup.add(particleSphere);

    // 2. Red icosahedron wireframe (Toxicology Archive)
    const icoGeometry = new THREE.IcosahedronGeometry(1.75, 1);
    const icoMaterial = new THREE.MeshBasicMaterial({
      color: 0xe62b2b,
      wireframe: true,
      transparent: true,
      opacity: activeSideRef.current === 'toxicology' ? 0.42 : 0.06,
      depthWrite: false,
    });
    const icoMesh = new THREE.Mesh(icoGeometry, icoMaterial);
    rigGroup.add(icoMesh);

    // 3. Orange torus-knot wireframe (Avp100x.ai)
    const knotGeometry = new THREE.TorusKnotGeometry(
      1.26,
      0.34,
      isSoftwareGL ? 56 : 96,
      isSoftwareGL ? 10 : 16,
    );
    const knotMaterial = new THREE.MeshBasicMaterial({
      color: 0xe06c47,
      wireframe: true,
      transparent: true,
      opacity: activeSideRef.current === 'avp' ? 0.42 : 0.06,
      depthWrite: false,
    });
    const knotMesh = new THREE.Mesh(knotGeometry, knotMaterial);
    rigGroup.add(knotMesh);

    // 4. Center shockwave ring
    const shockGeometry = new THREE.RingGeometry(0.16, 0.25, 48);
    const shockMaterial = new THREE.MeshBasicMaterial({
      color: activeSideRef.current === 'avp' ? 0xe06c47 : 0xe62b2b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const shockMesh = new THREE.Mesh(shockGeometry, shockMaterial);
    scene.add(shockMesh);

    // Pointer parallax state
    const pointerTarget = { x: 0, y: 0 };
    const pointerCurrent = { x: 0, y: 0 };
    const handlePointerMove = (event: PointerEvent) => {
      if (window.innerWidth <= 0 || window.innerHeight <= 0) return;
      pointerTarget.x = (event.clientX / window.innerWidth) * 2 - 1;
      pointerTarget.y = -((event.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    const handleResize = () => {
      if (!renderer || !container) return;
      const next = getSize();
      camera.aspect = next.width / next.height;
      camera.updateProjectionMatrix();
      renderer.setSize(next.width, next.height, false);
    };
    window.addEventListener('resize', handleResize);

    // Pause control: visibility, IntersectionObserver, and WebGL context loss
    let isVisible = true;
    let isTabActive = typeof document !== 'undefined' ? !document.hidden : true;
    let isContextLost = false;
    let isDisposed = false;
    let rafId = 0;
    let softwareTimer = 0;
    let lastTime = performance.now();

    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              const entry = entries[0];
              if (entry) {
                isVisible = entry.isIntersecting;
                if (isVisible && isTabActive && !isContextLost) {
                  lastTime = performance.now();
                  scheduleNextTick();
                }
              }
            },
            { threshold: 0.05 },
          )
        : null;
    observer?.observe(container);

    const handleVisibilityChange = () => {
      isTabActive = !document.hidden;
      if (isTabActive && isVisible && !isContextLost) {
        lastTime = performance.now();
        scheduleNextTick();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const canvasEl = renderer.domElement;
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      isContextLost = true;
      cancelScheduledTick();
    };
    const handleContextRestored = () => {
      isContextLost = false;
      lastTime = performance.now();
      scheduleNextTick();
    };
    canvasEl.addEventListener('webglcontextlost', handleContextLost);
    canvasEl.addEventListener('webglcontextrestored', handleContextRestored);

    function cancelScheduledTick() {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (softwareTimer) {
        window.clearTimeout(softwareTimer);
        softwareTimer = 0;
      }
    }

    function scheduleNextTick() {
      if (isDisposed || !isVisible || !isTabActive || isContextLost) return;
      cancelScheduledTick();
      if (isSoftwareGL) {
        softwareTimer = window.setTimeout(() => {
          rafId = window.requestAnimationFrame(tick);
        }, 32);
      } else {
        rafId = window.requestAnimationFrame(tick);
      }
    }

    function tick(now: number) {
      if (isDisposed || !renderer || !isVisible || !isTabActive || isContextLost) return;

      const rawDt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const speedFactor = reducedMotionRef.current ? 0.25 : 1;
      const dt = rawDt * speedFactor;

      // Crossfade objects smoothly
      const isTox = activeSideRef.current === 'toxicology';
      const targetIcoOpacity = isTox ? 0.44 : 0.06;
      const targetKnotOpacity = isTox ? 0.06 : 0.44;
      const targetIcoScale = isTox ? 1.05 : 0.72;
      const targetKnotScale = isTox ? 0.72 : 1.05;

      icoMaterial.opacity = THREE.MathUtils.damp(icoMaterial.opacity, targetIcoOpacity, 6, rawDt);
      knotMaterial.opacity = THREE.MathUtils.damp(knotMaterial.opacity, targetKnotOpacity, 6, rawDt);

      const nextIcoScale = THREE.MathUtils.damp(icoMesh.scale.x, targetIcoScale, 6, rawDt);
      icoMesh.scale.setScalar(nextIcoScale);

      const nextKnotScale = THREE.MathUtils.damp(knotMesh.scale.x, targetKnotScale, 6, rawDt);
      knotMesh.scale.setScalar(nextKnotScale);

      // Gentle ambient rotation
      particleSphere.rotation.y += dt * 0.14;
      particleSphere.rotation.x += dt * 0.05;
      icoMesh.rotation.y += dt * 0.36;
      icoMesh.rotation.x += dt * 0.18;
      knotMesh.rotation.y -= dt * 0.34;
      knotMesh.rotation.z += dt * 0.2;

      // Smooth pointer parallax
      const parallaxAmp = reducedMotionRef.current ? 0.12 : 0.42;
      pointerCurrent.x = THREE.MathUtils.damp(pointerCurrent.x, pointerTarget.x, 5, rawDt);
      pointerCurrent.y = THREE.MathUtils.damp(pointerCurrent.y, pointerTarget.y, 5, rawDt);
      rigGroup.position.x = pointerCurrent.x * parallaxAmp;
      rigGroup.position.y = pointerCurrent.y * (parallaxAmp * 0.7);
      rigGroup.rotation.y = pointerCurrent.x * 0.12;
      rigGroup.rotation.x = -pointerCurrent.y * 0.08;

      // Shockwave ring expansion
      const shock = shockTriggerRef.current;
      if (shock.progress < 1) {
        shock.progress = Math.min(1, shock.progress + rawDt * 1.25);
        const eased = 1 - Math.pow(1 - shock.progress, 3);
        const ringScale = 1 + eased * 18;
        shockMesh.scale.setScalar(ringScale);
        shockMaterial.color.copy(shock.side === 'avp' ? COLOR_AVP : COLOR_TOX);
        shockMaterial.opacity = (1 - shock.progress) * 0.68;
      } else if (shockMaterial.opacity > 0.001) {
        shockMaterial.opacity = 0;
      }

      renderer.render(scene, camera);
      scheduleNextTick();
    }

    scheduleNextTick();

    return () => {
      isDisposed = true;
      cancelScheduledTick();
      observer?.disconnect();
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      canvasEl.removeEventListener('webglcontextlost', handleContextLost);
      canvasEl.removeEventListener('webglcontextrestored', handleContextRestored);

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });

      renderer?.dispose();
      if (canvasEl.parentNode === container) {
        container.removeChild(canvasEl);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="absolute inset-0 pointer-events-none overflow-hidden"
    >
      {webglUnsupported && (
        <div
          className="absolute inset-0"
          style={{
            background:
              activeSide === 'avp'
                ? 'radial-gradient(circle at 60% 45%, rgba(224,108,71,0.18), transparent 60%)'
                : 'radial-gradient(circle at 40% 45%, rgba(230,43,43,0.18), transparent 60%)',
          }}
        />
      )}
    </div>
  );
};
