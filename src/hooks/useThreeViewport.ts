import { useCallback, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  buildPlateWithMarkings,
  disposeGroupResources,
} from '../utils/viewportGuides';

export interface ViewportLightConfig {
  hemisphere?: {
    skyColor?: string;
    groundColor?: string;
    intensity?: number;
  };
  key?: {
    color?: string;
    intensity?: number;
    position?: [number, number, number];
    shadowFrustum?: number;
    shadowNear?: number;
    shadowFar?: number;
  };
  fill?: {
    color: string;
    intensity: number;
    position: [number, number, number];
  } | null;
  rim?: {
    color?: string;
    intensity?: number;
    position?: [number, number, number];
  };
}

export interface ThreeViewportContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  controls: OrbitControls;
  plateGroup: THREE.Group;
  plateMat: THREE.MeshStandardMaterial;
  shadowPlane: THREE.Mesh | null;
  rulerGroup: THREE.Group;
  requestRender: () => void;
}

export interface UseThreeViewportOptions {
  backgroundColor?: string;
  camera?: {
    fov?: number;
    near?: number;
    far?: number;
    initialPosition?: [number, number, number];
  };
  controls?: {
    dampingFactor?: number;
    minDistance?: number;
    maxDistance?: number;
    maxPolarAngle?: number;
    target?: [number, number, number];
    autoRotateSpeed?: number;
  };
  lighting?: ViewportLightConfig;
  bedSizeMm: number;
  showBuildPlate: boolean;
  autoRotate: boolean;
  useShadowPlane?: boolean;
  isCameraBelow?: (camera: THREE.PerspectiveCamera) => boolean;
  onInit?: (ctx: ThreeViewportContext) => (() => void) | void;
  onResize?: (ctx: ThreeViewportContext, width: number, height: number) => void;
  onControlsStart?: () => void;
}

export interface UseThreeViewportResult {
  containerRef: React.RefObject<HTMLDivElement | null>;
  sceneRef: React.MutableRefObject<THREE.Scene | null>;
  cameraRef: React.MutableRefObject<THREE.PerspectiveCamera | null>;
  controlsRef: React.MutableRefObject<OrbitControls | null>;
  plateGroupRef: React.MutableRefObject<THREE.Group | null>;
  plateMatRef: React.MutableRefObject<THREE.MeshStandardMaterial | null>;
  shadowPlaneRef: React.MutableRefObject<THREE.Mesh | null>;
  rulerGroupRef: React.MutableRefObject<THREE.Group | null>;
  requestRender: () => void;
}

/**
 * Shared Three.js viewport hook with studio lighting, build plate, height ruler,
 * ResizeObserver, full GPU resource disposal, and on-demand rendering.
 */
export function useThreeViewport(options: UseThreeViewportOptions): UseThreeViewportResult {
  const {
    backgroundColor = '#13161b',
    camera: cameraCfg,
    controls: controlsCfg,
    lighting,
    bedSizeMm,
    showBuildPlate,
    autoRotate,
    useShadowPlane = false,
    isCameraBelow,
    onInit,
    onResize,
    onControlsStart,
  } = options;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const plateGroupRef = useRef<THREE.Group | null>(null);
  const plateMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const shadowPlaneRef = useRef<THREE.Mesh | null>(null);
  const rulerGroupRef = useRef<THREE.Group | null>(null);

  const autoRotateRef = useRef(autoRotate);
  autoRotateRef.current = autoRotate;

  const initialBedSizeRef = useRef(bedSizeMm);
  const initialShowBuildPlateRef = useRef(showBuildPlate);
  const isCameraBelowRef = useRef(isCameraBelow);
  isCameraBelowRef.current = isCameraBelow;

  const onInitRef = useRef(onInit);
  onInitRef.current = onInit;
  const onResizeRef = useRef(onResize);
  onResizeRef.current = onResize;
  const onControlsStartRef = useRef(onControlsStart);
  onControlsStartRef.current = onControlsStart;

  const requestRenderImplRef = useRef<(() => void) | null>(null);
  const requestRender = useCallback(() => {
    requestRenderImplRef.current?.();
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(backgroundColor);
    sceneRef.current = scene;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    const camera = new THREE.PerspectiveCamera(
      cameraCfg?.fov ?? 40,
      width / height,
      cameraCfg?.near ?? 0.5,
      cameraCfg?.far ?? 1200
    );
    const initPos = cameraCfg?.initialPosition ?? [78, 66, 86];
    camera.position.set(initPos[0], initPos[1], initPos[2]);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = controlsCfg?.dampingFactor ?? 0.06;
    controls.minDistance = controlsCfg?.minDistance ?? 24;
    controls.maxDistance = controlsCfg?.maxDistance ?? 900;
    if (controlsCfg?.maxPolarAngle !== undefined) {
      controls.maxPolarAngle = controlsCfg.maxPolarAngle;
    }
    const initTarget = controlsCfg?.target ?? [0, 18, 0];
    controls.target.set(initTarget[0], initTarget[1], initTarget[2]);
    controls.autoRotate = autoRotateRef.current;
    if (controlsCfg?.autoRotateSpeed !== undefined) {
      controls.autoRotateSpeed = controlsCfg.autoRotateSpeed;
    }
    controls.update();
    controlsRef.current = controls;

    // Studio lighting rig
    const hemiCfg = lighting?.hemisphere;
    const hemiLight = new THREE.HemisphereLight(
      hemiCfg?.skyColor ?? '#eef4ff',
      hemiCfg?.groundColor ?? '#2b303a',
      hemiCfg?.intensity ?? 0.9
    );
    scene.add(hemiLight);

    const keyCfg = lighting?.key;
    const keyLight = new THREE.DirectionalLight(
      keyCfg?.color ?? '#fff8ee',
      keyCfg?.intensity ?? 1.65
    );
    const keyPos = keyCfg?.position ?? [75, 130, 85];
    keyLight.position.set(keyPos[0], keyPos[1], keyPos[2]);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = keyCfg?.shadowNear ?? 20;
    keyLight.shadow.camera.far = keyCfg?.shadowFar ?? 360;
    const d = keyCfg?.shadowFrustum ?? 110;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    if (lighting?.fill !== null) {
      const fillCfg = lighting?.fill;
      const fillLight = new THREE.DirectionalLight(
        fillCfg?.color ?? '#b7d2f2',
        fillCfg?.intensity ?? 0.65
      );
      const fillPos = fillCfg?.position ?? [-90, 55, -60];
      fillLight.position.set(fillPos[0], fillPos[1], fillPos[2]);
      scene.add(fillLight);
    }

    const rimCfg = lighting?.rim;
    const rimLight = new THREE.DirectionalLight(
      rimCfg?.color ?? '#ffd7b5',
      rimCfg?.intensity ?? 0.45
    );
    const rimPos = rimCfg?.position ?? [0, 40, -110];
    rimLight.position.set(rimPos[0], rimPos[1], rimPos[2]);
    scene.add(rimLight);

    // 3D Printer Build Plate with Width & Length Markings
    const plateGroup = new THREE.Group();
    const plateMat = new THREE.MeshStandardMaterial({
      color: '#1b1f26',
      roughness: 0.88,
      metalness: 0.12,
      transparent: true,
      opacity: 1,
    });
    plateMatRef.current = plateMat;

    let shadowPlane: THREE.Mesh | null = null;
    if (useShadowPlane) {
      shadowPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(initialBedSizeRef.current, initialBedSizeRef.current),
        new THREE.ShadowMaterial({ opacity: 0.34 })
      );
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.position.y = 0.03;
      shadowPlane.receiveShadow = true;
    }
    shadowPlaneRef.current = shadowPlane;

    buildPlateWithMarkings(
      plateGroup,
      initialBedSizeRef.current,
      plateMat,
      shadowPlane ?? undefined
    );
    plateGroup.visible = initialShowBuildPlateRef.current;
    scene.add(plateGroup);
    plateGroupRef.current = plateGroup;

    // 3D Vertical Height Ruler
    const rulerGroup = new THREE.Group();
    rulerGroup.visible = initialShowBuildPlateRef.current;
    scene.add(rulerGroup);
    rulerGroupRef.current = rulerGroup;

    // On-demand render loop state
    let rafId = 0;
    let disposed = false;
    let isUpdatingControls = false;
    let dampingActive = false;
    let settledFrames = 0;
    const prevCamPos = new THREE.Vector3();
    const prevTarget = new THREE.Vector3();

    const renderFrame = () => {
      const fromBelow = isCameraBelowRef.current
        ? isCameraBelowRef.current(camera)
        : camera.position.y < -0.5;
      plateMat.opacity = fromBelow ? 0.08 : 1;
      plateMat.depthWrite = !fromBelow;
      if (shadowPlane) {
        shadowPlane.visible = !fromBelow;
      }
      renderer.render(scene, camera);
    };

    const tick = () => {
      rafId = 0;
      if (disposed) return;

      prevCamPos.copy(camera.position);
      prevTarget.copy(controls.target);

      isUpdatingControls = true;
      controls.update();
      isUpdatingControls = false;

      renderFrame();

      const posDelta = camera.position.distanceTo(prevCamPos);
      const targetDelta = controls.target.distanceTo(prevTarget);

      if (autoRotateRef.current) {
        settledFrames = 0;
        rafId = requestAnimationFrame(tick);
      } else if (dampingActive) {
        if (posDelta < 1e-4 && targetDelta < 1e-4) {
          settledFrames += 1;
        } else {
          settledFrames = 0;
        }
        if (settledFrames < 2) {
          rafId = requestAnimationFrame(tick);
        } else {
          dampingActive = false;
          settledFrames = 0;
        }
      }
    };

    const scheduleFrame = () => {
      if (disposed || rafId !== 0) return;
      rafId = requestAnimationFrame(tick);
    };

    requestRenderImplRef.current = scheduleFrame;

    const handleControlsStart = () => {
      dampingActive = true;
      settledFrames = 0;
      onControlsStartRef.current?.();
      scheduleFrame();
    };

    const handleControlsChange = () => {
      if (isUpdatingControls) return;
      dampingActive = true;
      settledFrames = 0;
      scheduleFrame();
    };

    controls.addEventListener('start', handleControlsStart);
    controls.addEventListener('change', handleControlsChange);

    const ctx: ThreeViewportContext = {
      scene,
      camera,
      renderer,
      controls,
      plateGroup,
      plateMat,
      shadowPlane,
      rulerGroup,
      requestRender: scheduleFrame,
    };

    const cleanupOnInit = onInitRef.current?.(ctx);

    const resizeObserver = new ResizeObserver(() => {
      if (!container || disposed) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        onResizeRef.current?.(ctx, w, h);
        renderFrame();
      }
    });
    resizeObserver.observe(container);

    // Render initial frame
    scheduleFrame();

    return () => {
      disposed = true;
      requestRenderImplRef.current = null;
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
      }
      resizeObserver.disconnect();
      controls.removeEventListener('start', handleControlsStart);
      controls.removeEventListener('change', handleControlsChange);
      controls.dispose();
      if (typeof cleanupOnInit === 'function') {
        cleanupOnInit();
      }
      plateMat.dispose();
      disposeGroupResources(plateGroup);
      disposeGroupResources(rulerGroup);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update autoRotate and start/stop loop accordingly
  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
    if (autoRotate) {
      requestRender();
    }
  }, [autoRotate, requestRender]);

  // Update build plate and height ruler visibility without rebuilding markings
  useEffect(() => {
    if (plateGroupRef.current) {
      plateGroupRef.current.visible = showBuildPlate;
    }
    if (rulerGroupRef.current) {
      rulerGroupRef.current.visible = showBuildPlate;
    }
    requestRender();
  }, [showBuildPlate, requestRender]);

  // Rebuild build plate markings only when bedSizeMm changes
  const prevBedSizeRef = useRef(bedSizeMm);
  useEffect(() => {
    if (prevBedSizeRef.current === bedSizeMm) return;
    prevBedSizeRef.current = bedSizeMm;
    if (plateGroupRef.current && plateMatRef.current) {
      buildPlateWithMarkings(
        plateGroupRef.current,
        bedSizeMm,
        plateMatRef.current,
        shadowPlaneRef.current ?? undefined
      );
      requestRender();
    }
  }, [bedSizeMm, requestRender]);

  return {
    containerRef,
    sceneRef,
    cameraRef,
    controlsRef,
    plateGroupRef,
    plateMatRef,
    shadowPlaneRef,
    rulerGroupRef,
    requestRender,
  };
}
