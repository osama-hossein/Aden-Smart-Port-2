import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { PortInfrastructure3D } from './PortInfrastructure3D';
import { OPEN_INSPECT_LIFT_Y } from './OpenYardContainerInspector3D';
import { YardCargoInstanced3D } from './YardCargoInstanced3D';
import type {
  PortYard3DModelData,
  YardCameraFocus,
  YardCargoItem3D,
  YardColorMode,
} from './yard3DLogic';
import { createProceduralYardTextures } from './yardProceduralTextures';

export interface PortYard3DSceneProps {
  model: PortYard3DModelData;
  colorMode: YardColorMode;
  activeZoneKey: string;
  cameraCommandSeq: number;
  cutawayRoofs: boolean;
  selectedItemId: string | null;
  canInspectSelectedInterior: boolean;
  onSelectItem: (item: YardCargoItem3D | null) => void;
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

interface EnvCleanupProps {
  isDark: boolean;
  onContextLost: () => void;
  onContextRestored: () => void;
}

function YardSceneEnvironment({
  isDark,
  onContextLost,
  onContextRestored,
}: EnvCleanupProps) {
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

  useEffect(() => {
    const bgHex = isDark ? '#070f1d' : '#c6daee';
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, isDark ? 0.0068 : 0.0052);
    return () => {
      scene.fog = null;
    };
  }, [scene, isDark]);

  return null;
}

interface YardCameraRigProps {
  focus: YardCameraFocus;
  cameraCommandSeq: number;
  selectedItem: YardCargoItem3D | null;
  canInspectSelectedInterior: boolean;
  isSoftwareGl: boolean;
}

function YardCameraRig({
  focus,
  cameraCommandSeq,
  selectedItem,
  canInspectSelectedInterior,
  isSoftwareGl,
}: YardCameraRigProps) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const { camera } = useThree();
  const isTransitioningRef = useRef(false);
  const lastSeqRef = useRef(-1);
  const lastSelectedIdRef = useRef<string | null>(null);

  // Smoothly focus camera whenever a Zone Tab or Reset View is triggered
  useEffect(() => {
    if (cameraCommandSeq === lastSeqRef.current) return;
    lastSeqRef.current = cameraCommandSeq;
    _targetCamPos.set(...focus.position);
    _targetLookAt.set(...focus.target);
    isTransitioningRef.current = true;
  }, [focus, cameraCommandSeq]);

  // Smoothly zoom camera into inspection angle (elevated if open, in-stack if sealed)
  useEffect(() => {
    if (selectedItem?.id === lastSelectedIdRef.current) return;
    lastSelectedIdRef.current = selectedItem?.id ?? null;

    if (selectedItem) {
      const [x, y, z] = selectedItem.position;
      const focusY = canInspectSelectedInterior ? y + OPEN_INSPECT_LIFT_Y : y + 0.35;
      const cosR = Math.cos(selectedItem.rotationY);
      const sinR = Math.sin(selectedItem.rotationY);
      const localOffsetX = canInspectSelectedInterior ? 4.2 : 5.4;
      const localOffsetZ = canInspectSelectedInterior ? 4.6 : 5.8;
      const worldOffsetX = localOffsetX * cosR + localOffsetZ * sinR;
      const worldOffsetZ = -localOffsetX * sinR + localOffsetZ * cosR;

      _targetLookAt.set(x, focusY, z);
      _targetCamPos.set(
        x + worldOffsetX,
        focusY + (canInspectSelectedInterior ? 2.05 : 2.8),
        z + worldOffsetZ
      );
      isTransitioningRef.current = true;
    }
  }, [selectedItem, canInspectSelectedInterior]);

  useFrame((_, rawDelta) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const dt = Math.min(rawDelta, 0.08);

    if (isTransitioningRef.current) {
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCamPos.x, 5.2, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCamPos.y, 5.2, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCamPos.z, 5.2, dt);

      controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLookAt.x, 5.2, dt);
      controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLookAt.y, 5.2, dt);
      controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLookAt.z, 5.2, dt);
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
      minDistance={3.0}
      maxDistance={82}
      minPolarAngle={0.14}
      maxPolarAngle={Math.PI / 2 - 0.06}
      target={focus.target}
      onStart={() => {
        isTransitioningRef.current = false;
      }}
    />
  );
}

interface InnerSceneProps extends PortYard3DSceneProps {
  isSoftwareGl: boolean;
  onContextLost: () => void;
  onContextRestored: () => void;
}

function YardSceneContents({
  model,
  colorMode,
  activeZoneKey,
  cameraCommandSeq,
  cutawayRoofs,
  selectedItemId,
  canInspectSelectedInterior,
  onSelectItem,
  isDark,
  isSoftwareGl,
  onContextLost,
  onContextRestored,
}: InnerSceneProps) {
  const { gl } = useThree();

  const textures = useMemo(() => {
    const maxAniso = Math.min(8, gl.capabilities.getMaxAnisotropy?.() || 4);
    return createProceduralYardTextures(maxAniso);
  }, [gl]);

  useEffect(() => {
    return () => {
      textures.dispose();
    };
  }, [textures]);

  const activeFocus =
    model.cameraTargets[activeZoneKey] ?? model.cameraTargets.all;

  const selectedItem = useMemo(
    () => model.items.find((i) => i.id === selectedItemId) ?? null,
    [model.items, selectedItemId]
  );

  return (
    <>
      <YardSceneEnvironment
        isDark={isDark}
        onContextLost={onContextLost}
        onContextRestored={onContextRestored}
      />

      {/* Balanced 3-Point Warm Sun / Cool Coastal Sky Studio Lighting */}
      <hemisphereLight
        args={[
          isDark ? '#93c5fd' : '#e0f2fe',
          isDark ? '#0f172a' : '#334155',
          isDark ? 0.92 : 1.12,
        ]}
      />
      <directionalLight
        position={[32, 42, 26]}
        intensity={isDark ? 1.85 : 2.15}
        color="#fff3dc"
        castShadow={!isSoftwareGl}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-44}
        shadow-camera-right={36}
        shadow-camera-top={32}
        shadow-camera-bottom={-32}
        shadow-camera-near={4}
        shadow-camera-far={120}
        shadow-bias={-0.0005}
        shadow-normalBias={0.025}
      />
      <directionalLight
        position={[-34, 18, -22]}
        intensity={isDark ? 0.65 : 0.55}
        color="#93c5fd"
      />

      {/* Port of Aden Terminals, Quay Aprons, Cranes, Covered Shed & Oil Harbor */}
      <PortInfrastructure3D
        blocks={model.blocks}
        textures={textures}
        cutawayRoofs={cutawayRoofs}
        isDark={isDark}
        isSoftwareGl={isSoftwareGl}
      />

      {/* 60fps Instanced Yard Containers & Bulk Warehouse Stacks */}
      <YardCargoInstanced3D
        items={model.items}
        colorMode={colorMode}
        activeTerminalFilter={activeFocus.terminalCode}
        selectedItemId={selectedItemId}
        canInspectSelectedInterior={canInspectSelectedInterior}
        onSelectItem={onSelectItem}
        textures={textures}
        isSoftwareGl={isSoftwareGl}
      />

      <YardCameraRig
        focus={activeFocus}
        cameraCommandSeq={cameraCommandSeq}
        selectedItem={selectedItem}
        canInspectSelectedInterior={canInspectSelectedInterior}
        isSoftwareGl={isSoftwareGl}
      />
    </>
  );
}

export function PortYard3DScene(props: PortYard3DSceneProps) {
  const isSoftwareGl = useMemo(() => detectSoftwareGl(), []);
  const [contextLost, setContextLost] = useState(false);

  const initialFocus =
    props.model.cameraTargets[props.activeZoneKey] ?? props.model.cameraTargets.all;

  return (
    <div className="relative h-full w-full">
      {contextLost ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-surface-sunken p-6 text-center">
          <p className="text-sm font-semibold text-foreground">
            WebGL 3D context paused or unavailable
          </p>
          <p className="max-w-sm text-xs text-muted-foreground">
            Close and reopen the 3D Port Terminal & Yard Visualizer to reinitialize the viewport.
          </p>
        </div>
      ) : (
        <Canvas
          shadows={!isSoftwareGl}
          dpr={isSoftwareGl ? 1 : [1, 2]}
          camera={{
            position: initialFocus.position,
            fov: 42,
            near: 0.3,
            far: 320,
          }}
          gl={{
            antialias: !isSoftwareGl,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.08,
            outputColorSpace: THREE.SRGBColorSpace,
          }}
          onPointerMissed={() => props.onSelectItem(null)}
        >
          <YardSceneContents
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
