import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { ContainerStack3D } from './ContainerStack3D';
import { createProceduralVesselTextures } from './proceduralTextures';
import { VesselHull3D } from './VesselHull3D';
import type {
  Container3DItem,
  ContainerColorMode,
  Vessel3DModelData,
} from './vessel3DLogic';

export type CameraPresetKey = 'overview' | 'bow' | 'top' | 'stern';

export interface Vessel3DSceneProps {
  model: Vessel3DModelData;
  xRayHull: boolean;
  colorMode: ContainerColorMode;
  selectedTierCap: number;
  isolateSingleTier: boolean;
  selectedContainerId: string | null;
  canInspectSelectedInterior: boolean;
  onSelectContainer: (container: Container3DItem | null) => void;
  cameraPreset: { key: CameraPresetKey; seq: number };
  isDark: boolean;
}

const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

interface SceneEnvironmentProps {
  isDark: boolean;
  onContextLost: () => void;
  onContextRestored: () => void;
}

/**
 * Sets up procedural RoomEnvironment IBL reflections and ensures complete
 * WebGL resource disposal & context-loss guards on unmount.
 */
function SceneEnvironmentAndCleanup({
  isDark,
  onContextLost,
  onContextRestored,
}: SceneEnvironmentProps) {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const dom = gl.domElement;
    const handleLost = (e: Event) => {
      e.preventDefault();
      onContextLost();
    };
    const handleRestored = () => {
      onContextRestored();
    };
    dom.addEventListener('webglcontextlost', handleLost, false);
    dom.addEventListener('webglcontextrestored', handleRestored, false);

    return () => {
      dom.removeEventListener('webglcontextlost', handleLost);
      dom.removeEventListener('webglcontextrestored', handleRestored);
      scene.environment = null;
      envTarget.dispose();
    };
  }, [gl, scene, onContextLost, onContextRestored]);

  // Horizon-matched background & exponential fog
  useEffect(() => {
    const bgHex = isDark ? '#070f1d' : '#cfe0f0';
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, isDark ? 0.011 : 0.0085);
    return () => {
      scene.fog = null;
    };
  }, [scene, isDark]);

  return null;
}

interface CameraRigProps {
  cameraPreset: { key: CameraPresetKey; seq: number };
  selectedContainer: Container3DItem | null;
  canInspectSelectedInterior: boolean;
  deckY: number;
  hullBeam: number;
  isSoftwareGl: boolean;
}

const PRESET_VIEWS: Record<
  CameraPresetKey,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  overview: { pos: [17.5, 11.5, 19.5], target: [0.5, 1.4, 0] },
  bow: { pos: [20.5, 7.2, 11.5], target: [3.2, 1.5, 0] },
  top: { pos: [1.2, 26.5, 3.8], target: [0.5, 1.0, 0] },
  stern: { pos: [-19.5, 9.2, 13.5], target: [-2.0, 2.2, 0] },
};

function CameraRig({
  cameraPreset,
  selectedContainer,
  canInspectSelectedInterior,
  deckY,
  hullBeam,
  isSoftwareGl,
}: CameraRigProps) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const { camera } = useThree();
  const isTransitioningRef = useRef(false);
  const lastPresetSeqRef = useRef(cameraPreset.seq);
  const lastContainerIdRef = useRef<string | null>(null);

  // Trigger smooth camera focus when user picks a preset
  useEffect(() => {
    if (cameraPreset.seq !== lastPresetSeqRef.current) {
      lastPresetSeqRef.current = cameraPreset.seq;
      const view = PRESET_VIEWS[cameraPreset.key];
      _targetCamPos.set(...view.pos);
      _targetLookAt.set(...view.target);
      isTransitioningRef.current = true;
    }
  }, [cameraPreset]);

  // Smoothly frame the container when clicked (extracted if authorized, in-stack if sealed)
  useEffect(() => {
    if (selectedContainer?.id === lastContainerIdRef.current) return;
    lastContainerIdRef.current = selectedContainer?.id ?? null;

    if (selectedContainer) {
      const [bx, by, bz] = selectedContainer.position;
      if (canInspectSelectedInterior) {
        const outZ = selectedContainer.extractSide * (hullBeam / 2 + 2.15);
        const outY = Math.max(by + 0.55, deckY + 1.55);
        _targetLookAt.set(bx, outY, outZ);
        _targetCamPos.set(
          bx + 4.4,
          outY + 2.5,
          outZ + selectedContainer.extractSide * 5.2
        );
      } else {
        _targetLookAt.set(bx, by, bz);
        _targetCamPos.set(
          bx + 6.2,
          Math.max(by + 3.4, deckY + 3.2),
          bz + selectedContainer.extractSide * 7.5
        );
      }
      isTransitioningRef.current = true;
    }
  }, [selectedContainer, canInspectSelectedInterior, deckY, hullBeam]);

  useFrame((_, rawDelta) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const dt = Math.min(rawDelta, 0.08);

    if (isTransitioningRef.current) {
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCamPos.x, 5.5, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCamPos.y, 5.5, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCamPos.z, 5.5, dt);

      controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLookAt.x, 5.5, dt);
      controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLookAt.y, 5.5, dt);
      controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLookAt.z, 5.5, dt);
      controls.update();

      if (
        camera.position.distanceToSquared(_targetCamPos) < 0.04 &&
        controls.target.distanceToSquared(_targetLookAt) < 0.04
      ) {
        isTransitioningRef.current = false;
      }
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping={!isSoftwareGl}
      dampingFactor={0.06}
      enableRotate
      enableZoom
      enablePan
      minDistance={4.2}
      maxDistance={48}
      minPolarAngle={0.12}
      maxPolarAngle={Math.PI / 2 - 0.04}
      target={[0.5, 1.4, 0]}
      onStart={() => {
        // Immediately yield control to user drag/zoom
        isTransitioningRef.current = false;
      }}
    />
  );
}

interface SceneContentsProps extends Vessel3DSceneProps {
  isSoftwareGl: boolean;
  onContextLost: () => void;
  onContextRestored: () => void;
}

function SceneContents({
  model,
  xRayHull,
  colorMode,
  selectedTierCap,
  isolateSingleTier,
  selectedContainerId,
  canInspectSelectedInterior,
  onSelectContainer,
  cameraPreset,
  isDark,
  isSoftwareGl,
  onContextLost,
  onContextRestored,
}: SceneContentsProps) {
  const { gl } = useThree();

  const textures = useMemo(() => {
    const maxAniso = Math.min(8, gl.capabilities.getMaxAnisotropy?.() || 4);
    return createProceduralVesselTextures(maxAniso);
  }, [gl]);

  useEffect(() => {
    return () => {
      textures.dispose();
    };
  }, [textures]);

  const selectedContainer = useMemo(
    () => model.containers.find((c) => c.id === selectedContainerId) ?? null,
    [model.containers, selectedContainerId]
  );

  // Auto-hide hatch covers when slicing into hold tiers (tiers 0..2)
  const hideHatchCovers = selectedTierCap < 3;

  return (
    <>
      <SceneEnvironmentAndCleanup
        isDark={isDark}
        onContextLost={onContextLost}
        onContextRestored={onContextRestored}
      />

      {/* Warm/Cool 3-Point Studio Maritime Lighting Rig */}
      <hemisphereLight
        args={[isDark ? '#8eb4e6' : '#e0f2fe', isDark ? '#0b1829' : '#1e3a5f', isDark ? 0.85 : 1.05]}
      />
      <directionalLight
        position={[22, 26, 18]}
        intensity={isDark ? 1.85 : 2.15}
        color="#fff4e0"
        castShadow={!isSoftwareGl}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
        shadow-camera-near={2}
        shadow-camera-far={70}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      />
      {/* Cool Rim / Backlight to separate hull silhouette from ocean horizon */}
      <directionalLight
        position={[-18, 12, -16]}
        intensity={isDark ? 0.65 : 0.55}
        color="#93c5fd"
      />

      {/* Composite 3D Vessel Hull & Ocean */}
      <VesselHull3D
        model={model}
        xRayHull={xRayHull}
        hideHatchCovers={hideHatchCovers}
        textures={textures}
        isDark={isDark}
        isSoftwareGl={isSoftwareGl}
      />

      {/* Bay-Row-Tier Color-Coded Containers + Open Container Inspection */}
      <ContainerStack3D
        containers={model.containers}
        colorMode={colorMode}
        selectedTierCap={selectedTierCap}
        isolateSingleTier={isolateSingleTier}
        selectedContainerId={selectedContainerId}
        canInspectSelectedInterior={canInspectSelectedInterior}
        onSelectContainer={onSelectContainer}
        textures={textures}
        deckY={model.deckY}
        hullBeam={model.hullBeam}
        isSoftwareGl={isSoftwareGl}
      />

      <CameraRig
        cameraPreset={cameraPreset}
        selectedContainer={selectedContainer}
        canInspectSelectedInterior={canInspectSelectedInterior}
        deckY={model.deckY}
        hullBeam={model.hullBeam}
        isSoftwareGl={isSoftwareGl}
      />
    </>
  );
}

export function Vessel3DScene(props: Vessel3DSceneProps) {
  const isSoftwareGl = useMemo(() => detectSoftwareGl(), []);
  const [contextLost, setContextLost] = useState(false);

  return (
    <div className="relative h-full w-full">
      {contextLost ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-surface-sunken p-6 text-center">
          <p className="text-sm font-semibold text-foreground">
            WebGL 3D context paused or unavailable
          </p>
          <p className="max-w-sm text-xs text-muted-foreground">
            Hardware graphics context was released. Close and reopen the 3D drawer to reinitialize the viewport.
          </p>
        </div>
      ) : (
        <Canvas
          shadows={!isSoftwareGl}
          dpr={isSoftwareGl ? 1 : [1, 2]}
          camera={{ position: [17.5, 11.5, 19.5], fov: 40, near: 0.2, far: 260 }}
          gl={{
            antialias: !isSoftwareGl,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.08,
            outputColorSpace: THREE.SRGBColorSpace,
          }}
          onPointerMissed={() => props.onSelectContainer(null)}
        >
          <SceneContents
            {...props}
            isSoftwareGl={isSoftwareGl}
            onContextLost={() => setContextLost(true)}
            onContextRestored={() => setContextLost(false)}
          />
        </Canvas>
      )}
    </div>
  );
}
