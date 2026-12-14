import * as THREE from 'three';
import { isolateProductCanvas, synthesizeCleanBackCanvas } from './productMatting.js';
import { buildSculptedSolid, computeDepthMap } from './webgl3dEngine.js';
import { QUALITY_PROFILES, loadImage } from './webgl3dShaders.js';

const LIGHT_CONFIGS = [
  {
    ambient: 0xfffdf8,
    ambientInt: 1.28,
    key: 0xffffff,
    keyInt: 1.38,
    fill: 0xf5ede0,
    fillInt: 0.78,
    rim: 0xe4d2a6,
    rimInt: 0.66
  },
  {
    ambient: 0xfff7e8,
    ambientInt: 1.22,
    key: 0xffe5b8,
    keyInt: 1.52,
    fill: 0xf5d7a4,
    fillInt: 0.72,
    rim: 0xffcf7d,
    rimInt: 0.7
  },
  {
    ambient: 0xeef3fb,
    ambientInt: 1.18,
    key: 0xf7faff,
    keyInt: 1.44,
    fill: 0xcfdcf0,
    fillInt: 0.68,
    rim: 0xa9c5f5,
    rimInt: 0.72
  }
];

function createCanvasTexture(canvasSource) {
  const tex = new THREE.CanvasTexture(canvasSource);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function buildArchitecturalRoomEnv(renderer) {
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0xf4efe4);

    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 10),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    ceiling.position.set(0, 4, 0);
    ceiling.rotation.x = Math.PI / 2;

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 10),
      new THREE.MeshBasicMaterial({ color: 0xd8cbb2 })
    );
    floor.position.set(0, -4, 0);
    floor.rotation.x = -Math.PI / 2;

    const warmPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 5),
      new THREE.MeshBasicMaterial({ color: 0xfaf4e6 })
    );
    warmPanel.position.set(3.5, 1.2, 3.5);
    warmPanel.lookAt(0, 0, 0);

    envScene.add(ceiling, floor, warmPanel);
    const rt = pmrem.fromScene(envScene, 0.04);
    pmrem.dispose();
    ceiling.geometry.dispose();
    ceiling.material.dispose();
    floor.geometry.dispose();
    floor.material.dispose();
    warmPanel.geometry.dispose();
    warmPanel.material.dispose();
    return rt;
  } catch {
    return null;
  }
}

function createRoomPedestalGroup() {
  const group = new THREE.Group();

  const outerRingGeo = new THREE.RingGeometry(0.68, 0.705, 64);
  const outerRingMat = new THREE.MeshBasicMaterial({
    color: 0x8c7448,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide
  });
  const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
  outerRing.rotation.x = -Math.PI / 2;

  const innerDiscGeo = new THREE.CircleGeometry(0.67, 48);
  const innerDiscMat = new THREE.MeshBasicMaterial({
    color: 0xc2b088,
    transparent: true,
    opacity: 0.11,
    side: THREE.DoubleSide
  });
  const innerDisc = new THREE.Mesh(innerDiscGeo, innerDiscMat);
  innerDisc.rotation.x = -Math.PI / 2;
  innerDisc.position.y = -0.002;

  group.add(outerRing, innerDisc);
  group.position.y = -1.04;

  return {
    group,
    dispose: () => {
      outerRingGeo.dispose();
      outerRingMat.dispose();
      innerDiscGeo.dispose();
      innerDiscMat.dispose();
    }
  };
}

function buildThreeVolumetricGeometry(solid) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(solid.positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(solid.normals, 3));

  const flippedUvs = new Float32Array(solid.uvs.length);
  for (let i = 0; i < solid.uvs.length; i += 2) {
    flippedUvs[i] = solid.uvs[i];
    flippedUvs[i + 1] = 1 - solid.uvs[i + 1];
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(flippedUvs, 2));
  geo.setIndex(new THREE.BufferAttribute(solid.indices, 1));

  const pureFront = solid.pureFrontCount || 0;
  const frontAndFlank =
    solid.frontIndexCount || Math.floor(solid.indices.length / 2);
  const flankCount = Math.max(0, frontAndFlank - pureFront);
  const backCount = Math.max(0, solid.indices.length - frontAndFlank);

  geo.clearGroups();
  if (pureFront > 0 && flankCount > 0) {
    geo.addGroup(0, pureFront, 0);
    geo.addGroup(pureFront, flankCount, 1);
    geo.addGroup(frontAndFlank, backCount, 2);
  } else {
    geo.addGroup(0, frontAndFlank, 0);
    geo.addGroup(frontAndFlank, backCount, 2);
  }
  geo.computeBoundingSphere();
  return geo;
}

function createVolumetricSurfaceMaterial(primaryTex, secondaryRef, role = 'front') {
  const mat = new THREE.MeshStandardMaterial({
    map: primaryTex,
    roughness: role === 'flank' ? 0.68 : 0.62,
    metalness: 0.06,
    envMapIntensity: 0.52,
    transparent: false,
    side: THREE.DoubleSide
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uAltMap = secondaryRef.uAltMap;
    shader.uniforms.uAltBlend = secondaryRef.uAltBlend;
    shader.uniforms.uIsFlank = { value: role === 'flank' ? 1.0 : 0.0 };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vObjPos;
        varying vec3 vObjNorm;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vObjPos = position;
        vObjNorm = normalize(normal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uAltMap;
        uniform float uAltBlend;
        uniform float uIsFlank;
        varying vec3 vObjPos;
        varying vec3 vObjNorm;

        float hashWeave(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }`
      )
      .replace(
        '#include <map_fragment>',
        `
        float flankWeight = max(uIsFlank, smoothstep(0.16, 0.86, 1.0 - abs(vObjNorm.z)));
        vec2 centerUv = vec2(0.5, 0.5);
        vec2 safeUv = mix(vMapUv, mix(vMapUv, centerUv, 0.085), flankWeight);
        safeUv.x = clamp(safeUv.x + vObjPos.z * 0.045 * flankWeight, 0.02, 0.98);
        safeUv.y = clamp(safeUv.y + vObjPos.z * 0.065 * flankWeight, 0.02, 0.98);

        vec4 baseSample = texture2D(map, safeUv);
        vec2 mirrorUv = vec2(1.0 - safeUv.x, safeUv.y);
        vec4 altSample = texture2D(uAltMap, uIsFlank > 0.5 ? mirrorUv : safeUv);

        // On curved 3D lateral side-walls (left, right, top, bottom), blend smoothly from front texture (+Z) to back texture (-Z)
        float zBlend = uIsFlank > 0.5
          ? smoothstep(0.14, -0.14, vObjPos.z)
          : clamp(uAltBlend, 0.0, 1.0);
        vec4 sampledDiffuseColor = mix(baseSample, altSample, zBlend);

        float weaveA = hashWeave(floor(vObjPos.xy * 195.0 + vObjPos.z * 215.0));
        float weaveB = hashWeave(floor(vObjPos.zy * 165.0));
        float microGrain = ((weaveA * 0.6 + weaveB * 0.4) - 0.5) * 0.05 * (0.35 + 0.65 * flankWeight);
        // Subtle couture seam highlight & contour depth along the 3D equatorial profile
        float equatorSeam = exp(-abs(vObjPos.z) * 42.0) * uIsFlank * 0.045;
        float contourShade = 1.0 - flankWeight * 0.055 - equatorSeam;

        sampledDiffuseColor.rgb = clamp(sampledDiffuseColor.rgb * contourShade + microGrain, 0.0, 1.0);
        sampledDiffuseColor.a = 1.0;
        diffuseColor *= sampledDiffuseColor;
        `
      );
  };

  return mat;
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
  const {
    canvas,
    sources,
    backSource,
    propsRef,
    stateRef,
    onAngleChange,
    onError
  } = params;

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
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const envRt = buildArchitecturalRoomEnv(renderer);
  if (envRt) {
    scene.environment = envRt.texture;
  }

  const camera = new THREE.PerspectiveCamera(33, 1, 0.1, 30);
  camera.position.set(0, 0.03, 3.45);

  const hemi = new THREE.HemisphereLight(0xfffdf8, 0xd8cfc0, 1.28);
  const key = new THREE.DirectionalLight(0xffffff, 1.38);
  key.position.set(1.9, 2.2, 2.9);
  const fill = new THREE.DirectionalLight(0xf5ede0, 0.78);
  fill.position.set(-2.1, 0.7, 2.0);
  const rim = new THREE.DirectionalLight(0xe4d2a6, 0.66);
  rim.position.set(0.2, 1.6, -2.6);
  const sideFill = new THREE.DirectionalLight(0xfaf3e3, 0.54);
  sideFill.position.set(2.6, 0.2, -0.4);
  scene.add(hemi, key, fill, rim, sideFill);
  const lights = { hemi, key, fill, rim };

  const pedestal = createRoomPedestalGroup();
  if (propsRef.current.mode !== 'rail') {
    scene.add(pedestal.group);
  }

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
    : sources.slice(0, 9);

  Promise.all(allUrls.filter(Boolean).map(loadImage))
    .then((imgs) => {
      if (cancelled || !imgs.length) {
        return;
      }
      const opts = propsRef.current;
      const profile = QUALITY_PROFILES[opts.quality] || QUALITY_PROFILES.hd;
      const autoCutout = opts.autoCutout !== false;

      const isolatedCanvases = imgs.map((im) =>
        isolateProductCanvas(im, profile.maxTexSize, autoCutout)
      );
      const frontCanvas = isolatedCanvases[0];
      const backCanvas =
        isolatedCanvases.length >= 2
          ? isolatedCanvases[
              backSource ? 1 : Math.floor(isolatedCanvases.length / 2)
            ]
          : synthesizeCleanBackCanvas(frontCanvas);

      const depthData = computeDepthMap(frontCanvas, profile);
      const reliefStrength = Number.isFinite(opts.relief) ? opts.relief : 0.88;
      const solid = buildSculptedSolid(depthData, reliefStrength, profile);
      geometry = buildThreeVolumetricGeometry(solid);

      const angleTextures = isolatedCanvases.map(createCanvasTexture);
      const frontTex = angleTextures[0];
      const backTex =
        isolatedCanvases.length >= 2
          ? angleTextures[
              backSource ? 1 : Math.floor(angleTextures.length / 2)
            ]
          : createCanvasTexture(backCanvas);

      textures =
        isolatedCanvases.length >= 2 ? angleTextures : [frontTex, backTex];

      const frontBlendRef = {
        uAltMap: { value: angleTextures[1] || frontTex },
        uAltBlend: { value: 0.0 }
      };
      const flankBlendRef = {
        uAltMap: { value: backTex },
        uAltBlend: { value: 0.5 }
      };
      const backBlendRef = {
        uAltMap: { value: backTex },
        uAltBlend: { value: 0.0 }
      };

      const frontMat = createVolumetricSurfaceMaterial(
        frontTex,
        frontBlendRef,
        'front'
      );
      const flankMat = createVolumetricSurfaceMaterial(
        frontTex,
        flankBlendRef,
        'flank'
      );
      const backMat = createVolumetricSurfaceMaterial(
        backTex,
        backBlendRef,
        'back'
      );
      materials = [frontMat, flankMat, backMat];

      mesh = new THREE.Mesh(geometry, materials);
      const isRail = opts.mode === 'rail';
      const hookPivotY = isRail ? depthData.aspectH * 0.88 : 0;
      mesh.position.y = -hookPivotY;
      pivotGroup.position.y = hookPivotY;
      pedestal.group.position.y = -(depthData.aspectH + 0.12);
      pivotGroup.add(mesh);

      let lastTime = performance.now();

      const animate = (now) => {
        if (cancelled) return;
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

        if (angleTextures.length >= 3) {
          const tau = Math.PI * 2;
          const normYaw = (((st.yaw % tau) + tau) % tau) / tau;
          const pos = normYaw * angleTextures.length;
          const iA = Math.floor(pos) % angleTextures.length;
          const iB = (iA + 1) % angleTextures.length;
          const blend = pos - Math.floor(pos);
          frontMat.map = angleTextures[iA];
          frontBlendRef.uAltMap.value = angleTextures[iB];
          frontBlendRef.uAltBlend.value = blend;
        }

        if (p.mode === 'rail') {
          const restRad = ((p.restYawDeg ?? -24) * Math.PI) / 180;
          const goalYaw = p.hovered ? 0.18 : restRad;
          const prevYaw = st.yaw;
          const spring = 1 - Math.exp(-9.5 * dt);
          st.yaw += (goalYaw - st.yaw) * spring;
          const angVel = (st.yaw - prevYaw) / dt;
          const targetRoll =
            Math.max(-0.05, Math.min(0.05, -angVel * 0.015)) +
            Math.sin(st.time * 1.35 + (p.phaseOffset || 0)) *
              (p.hovered ? 0.008 : 0.004);
          st.roll =
            (st.roll || 0) +
            (targetRoll - (st.roll || 0)) * (1 - Math.exp(-8 * dt));
          st.pitch += ((p.hovered ? 0.02 : 0.03) - st.pitch) * spring;
        } else if (!st.dragging) {
          if (Math.abs(st.velX) > 0.0004 || Math.abs(st.velY || 0) > 0.0004) {
            st.yaw += st.velX;
            st.pitch = Math.max(
              -0.75,
              Math.min(0.75, st.pitch + (st.velY || 0))
            );
            const decay = Math.pow(0.91, dt * 60);
            st.velX *= decay;
            st.velY = (st.velY || 0) * decay;
          } else if (p.autoRotate) {
            st.yaw += 0.68 * dt * (p.speed || 1);
            st.pitch += (0.06 + Math.sin(st.time * 0.7) * 0.04 - st.pitch) * (1 - Math.exp(-4 * dt));
          } else if (typeof p.targetYawRad === 'number' && !st.manualOrbit) {
            let diff = p.targetYawRad - st.yaw;
            diff =
              (((diff + Math.PI) % (Math.PI * 2)) + Math.PI * 2) %
                (Math.PI * 2) -
              Math.PI;
            const spring = 1 - Math.exp(-9.2 * dt);
            st.yaw += diff * spring;
            const goalPitch = typeof p.targetPitchRad === 'number' ? p.targetPitchRad : 0.04;
            st.pitch += (goalPitch - st.pitch) * spring;
          }
          const swayTarget = Math.sin(st.time * 1.15) * 0.003;
          st.roll =
            (st.roll || 0) +
            (swayTarget - (st.roll || 0)) * (1 - Math.exp(-6 * dt));
        }

        const userZoom = st.userZoom || 1.0;
        const zoomScale = (p.zoom || 1.0) * userZoom;
        const hoverScale = p.mode === 'rail' && p.hovered ? 1.035 : 1;
        const finalScale = zoomScale * hoverScale;
        const floatY =
          p.mode === 'rail' ? 0 : Math.sin(st.time * 1.35) * 0.012;

        pivotGroup.rotation.set(st.pitch, st.yaw, st.roll || 0);
        pivotGroup.scale.setScalar(finalScale);
        pivotGroup.position.y =
          p.mode === 'rail' ? hookPivotY : floatY;
        mesh.position.y = p.mode === 'rail' ? -hookPivotY : 0;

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
    pedestal.dispose();
    if (envRt) envRt.dispose();
    if (geometry) geometry.dispose();
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
    renderer.dispose();
  };
}
