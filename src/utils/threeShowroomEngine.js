import * as THREE from 'three';
import { isolateProductCanvas, synthesizeCleanBackCanvas } from './productMatting.js';
import { buildSculptedSolid, computeDepthMap } from './webgl3dEngine.js';
import { QUALITY_PROFILES, loadImage } from './webgl3dShaders.js';

const LIGHT_CONFIGS = [
  {
    ambient: 0xfffdf8,
    ambientInt: 1.35,
    key: 0xffffff,
    keyInt: 1.25,
    fill: 0xf5ede0,
    fillInt: 0.65,
    rim: 0xefe3ce,
    rimInt: 0.42
  },
  {
    ambient: 0xfff7e8,
    ambientInt: 1.25,
    key: 0xffe5b8,
    keyInt: 1.45,
    fill: 0xf5d7a4,
    fillInt: 0.62,
    rim: 0xffcf7d,
    rimInt: 0.55
  },
  {
    ambient: 0xe8eef8,
    ambientInt: 1.12,
    key: 0xf4f8ff,
    keyInt: 1.38,
    fill: 0xc5d4ec,
    fillInt: 0.58,
    rim: 0x9fbef5,
    rimInt: 0.62
  }
];

function createCanvasTexture(canvasSource) {
  const tex = new THREE.CanvasTexture(canvasSource);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function buildThreeGarmentGeometry(solid) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(solid.positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(solid.normals, 3));

  // Flip V coordinate for Three.js CanvasTexture convention (flipY = true)
  const flippedUvs = new Float32Array(solid.uvs.length);
  for (let i = 0; i < solid.uvs.length; i += 2) {
    flippedUvs[i] = solid.uvs[i];
    flippedUvs[i + 1] = 1 - solid.uvs[i + 1];
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(flippedUvs, 2));
  geo.setIndex(new THREE.BufferAttribute(solid.indices, 1));

  const frontCount = solid.frontIndexCount || Math.floor(solid.indices.length / 2);
  const backCount = solid.indices.length - frontCount;
  geo.clearGroups();
  geo.addGroup(0, frontCount, 0);
  geo.addGroup(frontCount, backCount, 1);
  geo.computeBoundingSphere();
  return geo;
}

function applyLightPreset(lights, presetIdx) {
  const cfg = LIGHT_CONFIGS[presetIdx] || LIGHT_CONFIGS[0];
  lights.hemi.color.setHex(cfg.ambient);
  lights.hemi.intensity = cfg.ambientInt;
  lights.key.color.setHex(cfg.key);
  lights.key.intensity = cfg.keyInt;
  lights.fill.color.setHex(cfg.fill);
  lights.fill.intensity = cfg.fillInt;
  lights.rim.color.setHex(cfg.rim);
  lights.rim.intensity = cfg.rimInt;
}

export function mountThreeShowroomScene(params) {
  const { canvas, sources, backSource, propsRef, stateRef, onAngleChange, onError } = params;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance'
    });
  } catch {
    onError?.();
    return () => {};
  }

  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 30);
  camera.position.set(0, 0, 3.42);

  const hemi = new THREE.HemisphereLight(0xfffdf8, 0xdcd4c6, 1.35);
  const key = new THREE.DirectionalLight(0xffffff, 1.25);
  key.position.set(1.6, 2.1, 2.8);
  const fill = new THREE.DirectionalLight(0xf5ede0, 0.65);
  fill.position.set(-1.9, 0.6, 2.0);
  const rim = new THREE.DirectionalLight(0xefe3ce, 0.42);
  rim.position.set(0.3, 1.4, -2.2);
  scene.add(hemi, key, fill, rim);
  const lights = { hemi, key, fill, rim };

  const pivotGroup = new THREE.Group();
  scene.add(pivotGroup);

  let cancelled = false;
  let rafId = 0;
  let mesh = null;
  let geometry = null;
  let materials = [];
  let textures = [];
  let frameCounter = 0;
  let activeLightPreset = -1;

  const syncSize = () => {
    const profile =
      QUALITY_PROFILES[propsRef.current.quality] || QUALITY_PROFILES.standard;
    const dpr = Math.min(window.devicePixelRatio || 1, profile.maxDpr);
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      renderer.setSize(w, h, false);
      renderer.setPixelRatio(dpr);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
  };

  const allUrls = backSource
    ? [sources[0], backSource]
    : sources.slice(0, 6);

  Promise.all(allUrls.filter(Boolean).map(loadImage))
    .then((imgs) => {
      if (cancelled || !imgs.length) {
        return;
      }
      const opts = propsRef.current;
      const profile = QUALITY_PROFILES[opts.quality] || QUALITY_PROFILES.standard;
      const autoCutout = opts.autoCutout !== false;

      const frontCanvas = isolateProductCanvas(
        imgs[0],
        profile.maxTexSize,
        autoCutout
      );
      const hasExplicitBack = imgs.length >= 2;
      const rawBackImg = hasExplicitBack
        ? imgs[backSource ? 1 : Math.floor(imgs.length / 2)]
        : null;
      const backCanvas = rawBackImg
        ? isolateProductCanvas(rawBackImg, profile.maxTexSize, autoCutout)
        : synthesizeCleanBackCanvas(frontCanvas);

      const depthData = computeDepthMap(frontCanvas, profile);
      const reliefStrength = Number.isFinite(opts.relief) ? opts.relief : 0.65;
      const solid = buildSculptedSolid(depthData, reliefStrength, profile);
      geometry = buildThreeGarmentGeometry(solid);

      const frontTex = createCanvasTexture(frontCanvas);
      const backTex = createCanvasTexture(backCanvas);
      textures = [frontTex, backTex];

      const matBase = {
        roughness: 0.82,
        metalness: 0.03,
        transparent: true,
        alphaTest: 0.035,
        side: THREE.FrontSide
      };
      const frontMat = new THREE.MeshStandardMaterial({
        ...matBase,
        map: frontTex
      });
      const backMat = new THREE.MeshStandardMaterial({
        ...matBase,
        map: backTex
      });
      materials = [frontMat, backMat];

      mesh = new THREE.Mesh(geometry, materials);
      // Anchor pivot near the top hook so rail rotations & pendulum sway pivot naturally from the bar
      const hookPivotY = depthData.aspectH * 0.92;
      mesh.position.y = -hookPivotY;
      pivotGroup.position.y = hookPivotY;
      pivotGroup.add(mesh);

      let lastTime = performance.now();

      const animate = (now) => {
        if (cancelled) {
          return;
        }
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;
        syncSize();

        const p = propsRef.current;
        const st = stateRef.current;
        st.time += dt * (p.speed || 1);

        if (p.lightPreset !== activeLightPreset) {
          activeLightPreset = p.lightPreset || 0;
          applyLightPreset(lights, activeLightPreset);
        }

        if (p.mode === 'rail') {
          const restRad = ((p.restYawDeg ?? -26) * Math.PI) / 180;
          const goalYaw = p.hovered ? 0 : restRad;
          const prevYaw = st.yaw;
          const spring = 1 - Math.exp(-9.5 * dt);
          st.yaw += (goalYaw - st.yaw) * spring;
          const angVel = (st.yaw - prevYaw) / dt;
          const targetRoll =
            Math.max(-0.06, Math.min(0.06, -angVel * 0.018)) +
            Math.sin(st.time * 1.35 + (p.phaseOffset || 0)) * (p.hovered ? 0.008 : 0.004);
          st.roll = (st.roll || 0) + (targetRoll - (st.roll || 0)) * (1 - Math.exp(-8 * dt));
          st.pitch += ((p.hovered ? 0.015 : 0.025) - st.pitch) * spring;
        } else if (!st.dragging) {
          if (Math.abs(st.velX) > 0.0004) {
            st.yaw += st.velX;
            st.velX *= Math.pow(0.91, dt * 60);
          } else if (p.autoRotate) {
            if (p.spinMode === '360') {
              st.yaw += 0.62 * dt * (p.speed || 1);
            } else {
              const baseOffset = p.side === 'back' ? Math.PI : 0;
              st.yaw = baseOffset + Math.sin(st.time * 0.72) * 0.42;
            }
            st.pitch = 0.03 + Math.sin(st.time * 0.6) * 0.025;
          } else if (typeof p.targetYawRad === 'number') {
            // Shortest angular spring toward targetYawRad (Front 0 rad <-> Back PI rad)
            let diff = p.targetYawRad - st.yaw;
            diff = ((diff + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
            const spring = 1 - Math.exp(-9.2 * dt);
            st.yaw += diff * spring;
            st.pitch += (0.02 - st.pitch) * spring;
          }
          const swayTarget = Math.sin(st.time * 1.2) * 0.004;
          st.roll = (st.roll || 0) + (swayTarget - (st.roll || 0)) * (1 - Math.exp(-6 * dt));
        }

        const zoomScale = p.zoom || 1.0;
        const hoverScale = p.mode === 'rail' && p.hovered ? 1.035 : 1;
        const finalScale = zoomScale * hoverScale;
        const floatY =
          p.mode === 'rail'
            ? 0
            : Math.sin(st.time * 1.35) * 0.012;

        pivotGroup.rotation.set(st.pitch, st.yaw, st.roll || 0);
        pivotGroup.scale.setScalar(finalScale);
        // Keep top hook pinned on the rail bar in rail mode; center optically in focus mode
        pivotGroup.position.y =
          p.mode === 'rail' ? hookPivotY : hookPivotY * finalScale + floatY;
        mesh.position.y = -hookPivotY;

        renderer.render(scene, camera);

        frameCounter += 1;
        if (onAngleChange && frameCounter % 8 === 0) {
          const deg = Math.round((st.yaw * 180) / Math.PI);
          onAngleChange(((deg % 360) + 360) % 360);
        }
        rafId = window.requestAnimationFrame(animate);
      };

      rafId = window.requestAnimationFrame(animate);
    })
    .catch(() => onError?.());

  return () => {
    cancelled = true;
    window.cancelAnimationFrame(rafId);
    if (geometry) geometry.dispose();
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
    renderer.dispose();
  };
}
