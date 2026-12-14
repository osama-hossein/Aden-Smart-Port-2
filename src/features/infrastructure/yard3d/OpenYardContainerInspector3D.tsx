import { useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { CargoProps3D } from '../../maritime/vessel3d/CargoProps3D';
import type { YardCargoItem3D } from './yard3DLogic';
import type { ProceduralYardTextures } from './yardProceduralTextures';

export const OPEN_INSPECT_LIFT_Y = 2.35;

export interface OpenYardContainerInspector3DProps {
  item: YardCargoItem3D;
  colorHex: string;
  textures: ProceduralYardTextures;
  onClose: () => void;
}

/**
 * Recursively disposes every locally allocated BufferGeometry and Material inside a
 * Three.js subtree while preserving shared textures owned by the parent scene.
 */
function disposeSubtreeResources(
  root: THREE.Object3D | null,
  sharedTextures: Set<THREE.Texture>
): void {
  if (!root) return;
  const disposedGeometries = new Set<THREE.BufferGeometry>();
  const disposedMaterials = new Set<THREE.Material>();

  root.traverse((obj) => {
    const renderable = obj as THREE.Mesh | THREE.LineSegments | THREE.Line;
    if (renderable.geometry && !disposedGeometries.has(renderable.geometry)) {
      disposedGeometries.add(renderable.geometry);
      renderable.geometry.dispose();
    }

    const rawMat = (renderable as { material?: THREE.Material | THREE.Material[] }).material;
    if (!rawMat) return;
    const mats = Array.isArray(rawMat) ? rawMat : [rawMat];
    for (const mat of mats) {
      if (!mat || disposedMaterials.has(mat)) continue;
      disposedMaterials.add(mat);

      // Detach shared textures before disposing material so global yard textures stay intact
      const std = mat as THREE.MeshStandardMaterial;
      if (std.map && sharedTextures.has(std.map)) std.map = null;
      if (std.bumpMap && sharedTextures.has(std.bumpMap)) std.bumpMap = null;
      if (std.roughnessMap && sharedTextures.has(std.roughnessMap)) std.roughnessMap = null;
      if (std.normalMap && sharedTextures.has(std.normalMap)) std.normalMap = null;

      mat.dispose();
    }
  });
}

/**
 * On-demand 3D interior cargo inspector.
 * Mounted ONLY for the single clicked container or warehouse stack in the yard:
 * - Elevates & scales the inspected unit smoothly above its stack slot
 * - Fades outer corrugated walls to semi-transparent cutaway & swings twin doors open
 * - Dynamically mounts multi-part 3D interior cargo models matched to the active Shipment
 * - Explicitly disposes every interior & shell GPU geometry/material upon unmount
 */
export function OpenYardContainerInspector3D({
  item,
  colorHex,
  textures,
  onClose,
}: OpenYardContainerInspector3DProps) {
  const [len, h, wid] = item.dimensions;
  const [baseX, baseY, baseZ] = item.position;
  const isWarehouseBulk = item.kind === 'warehouse_bulk';
  const isEmptyUnit = item.itemCount <= 0 || item.packageUnit === 'EMPTY';

  const targetScale = isWarehouseBulk ? 1.32 : 1.48;
  const wallThickness = 0.032;

  const extractedGroupRef = useRef<THREE.Group>(null);
  const interiorGroupRef = useRef<THREE.Group>(null);
  const shellGroupRef = useRef<THREE.Group>(null);
  const leftDoorPivotRef = useRef<THREE.Group>(null);
  const rightDoorPivotRef = useRef<THREE.Group>(null);

  const animRef = useRef({
    liftY: 0,
    scale: 1,
    wallOpacity: 0.88,
    doorAngle: 0,
  });

  // Locally owned shell geometries & materials (disposed cleanly on unmount)
  const localRes = useMemo(() => {
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const ghostEdgesGeo = new THREE.EdgesGeometry(unitBox);
    unitBox.dispose();

    const liftLineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, h / 2, 0),
      new THREE.Vector3(0, OPEN_INSPECT_LIFT_Y - (h * targetScale) / 2, 0),
    ]);

    const ghostLineMat = new THREE.LineBasicMaterial({
      color: '#facc15',
      transparent: true,
      opacity: 0.85,
    });

    const wallMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      map: isWarehouseBulk ? textures.bulkCrateAlbedo : textures.containerAlbedo,
      bumpMap: isWarehouseBulk ? null : textures.containerBump,
      bumpScale: 0.03,
      roughness: 0.45,
      metalness: isWarehouseBulk ? 0.14 : 0.35,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const doorMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      map: textures.containerAlbedo,
      bumpMap: textures.containerBump,
      bumpScale: 0.025,
      roughness: 0.44,
      metalness: 0.42,
    });

    const frameMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.4,
      metalness: 0.72,
    });

    const floorMat = new THREE.MeshStandardMaterial({
      color: isWarehouseBulk ? '#9a6d3f' : '#334155',
      roughness: isWarehouseBulk ? 0.85 : 0.65,
      metalness: isWarehouseBulk ? 0.05 : 0.45,
    });

    const lockBarMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.25,
      metalness: 0.88,
    });

    return {
      ghostEdgesGeo,
      liftLineGeo,
      ghostLineMat,
      wallMat,
      doorMat,
      frameMat,
      floorMat,
      lockBarMat,
    };
  }, [colorHex, h, isWarehouseBulk, targetScale, textures]);

  // Keep live color mode changes synced onto the opened container shell without remounting
  useEffect(() => {
    localRes.wallMat.color.set(colorHex);
    localRes.doorMat.color.set(colorHex);
  }, [colorHex, localRes]);

  // Deterministic GPU cleanup on unmount or container switch
  useEffect(() => {
    const interiorNode = interiorGroupRef.current;
    const shellNode = shellGroupRef.current;
    const sharedTextures = new Set<THREE.Texture>([
      textures.containerAlbedo,
      textures.containerBump,
      textures.bulkCrateAlbedo,
    ]);

    return () => {
      disposeSubtreeResources(interiorNode, sharedTextures);
      disposeSubtreeResources(shellNode, sharedTextures);

      localRes.ghostEdgesGeo.dispose();
      localRes.liftLineGeo.dispose();
      localRes.ghostLineMat.dispose();

      // Clear shared texture refs before material disposal
      localRes.wallMat.map = null;
      localRes.wallMat.bumpMap = null;
      localRes.wallMat.dispose();

      localRes.doorMat.map = null;
      localRes.doorMat.bumpMap = null;
      localRes.doorMat.dispose();

      localRes.frameMat.dispose();
      localRes.floorMat.dispose();
      localRes.lockBarMat.dispose();
    };
  }, [localRes, textures]);

  // Smoothly animate container lift, scale, cutaway fade, and twin door swing
  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.08);
    const anim = animRef.current;

    anim.liftY = THREE.MathUtils.damp(anim.liftY, OPEN_INSPECT_LIFT_Y, 6.2, dt);
    anim.scale = THREE.MathUtils.damp(anim.scale, targetScale, 6.2, dt);
    anim.wallOpacity = THREE.MathUtils.damp(
      anim.wallOpacity,
      isWarehouseBulk ? 0.14 : 0.17,
      5.5,
      dt
    );
    anim.doorAngle = THREE.MathUtils.damp(anim.doorAngle, 2.02, 5.2, dt);

    if (extractedGroupRef.current) {
      extractedGroupRef.current.position.y = anim.liftY;
      extractedGroupRef.current.scale.setScalar(anim.scale);
    }

    localRes.wallMat.opacity = anim.wallOpacity;

    if (leftDoorPivotRef.current && rightDoorPivotRef.current) {
      // Doors sit on the +X end face and swing outward away from the interior
      leftDoorPivotRef.current.rotation.y = anim.doorAngle;
      rightDoorPivotRef.current.rotation.y = -anim.doorAngle;
    }
  });

  const handleShellClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onClose();
  };

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (typeof document !== 'undefined') {
      document.body.style.cursor = 'pointer';
    }
  };

  const handlePointerOut = () => {
    if (typeof document !== 'undefined') {
      document.body.style.cursor = 'auto';
    }
  };

  const doorWid = wid / 2 - 0.02;
  const doorH = h - 0.08;
  const postSize = 0.048;

  return (
    <group position={[baseX, baseY, baseZ]} rotation={[0, item.rotationY, 0]}>
      {/* Wireframe Ghost Marker in the Original Yard Slot */}
      <lineSegments
        geometry={localRes.ghostEdgesGeo}
        material={localRes.ghostLineMat}
        scale={[len * 1.02, h * 1.02, wid * 1.02]}
      />

      {/* Vertical Gold Extraction Connector Beam */}
      <lineSegments geometry={localRes.liftLineGeo} material={localRes.ghostLineMat} />

      {/* Elevated & Opened Container Inspection Rig */}
      <group
        ref={extractedGroupRef}
        onClick={handleShellClick}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
      >
        {/* Dedicated Warm Interior Studio Fill Light (zero global overhead — mounts only during inspection) */}
        <pointLight
          position={[len * 0.35, h * 0.65, wid * 0.85]}
          intensity={1.35}
          distance={9}
          color="#fff7ed"
        />

        {/* Dynamic On-Demand 3D Interior Cargo Models (Bound to Shipment Cargo Category) */}
        <group ref={interiorGroupRef}>
          {isEmptyUnit ? (
            /* Clean bare steel container deck tie-down rails for empty positioning units */
            <group>
              <mesh position={[0, -h / 2 + 0.048, -wid * 0.34]} material={localRes.lockBarMat}>
                <boxGeometry args={[len * 0.86, 0.018, 0.035]} />
              </mesh>
              <mesh position={[0, -h / 2 + 0.048, wid * 0.34]} material={localRes.lockBarMat}>
                <boxGeometry args={[len * 0.86, 0.018, 0.035]} />
              </mesh>
            </group>
          ) : (
            <CargoProps3D propType={item.interiorPropType} dimensions={item.dimensions} />
          )}
        </group>

        {/* Cutaway Container Shell, Corner Frame & Articulated Rear Doors */}
        <group ref={shellGroupRef}>
          {/* Solid Structural Floor Deck */}
          <mesh position={[0, -h / 2 + 0.02, 0]} material={localRes.floorMat}>
            <boxGeometry args={[len, 0.04, wid]} />
          </mesh>

          {/* Gold Highlight Perimeter Frame */}
          <lineSegments
            geometry={localRes.ghostEdgesGeo}
            material={localRes.ghostLineMat}
            scale={[len * 1.015, h * 1.015, wid * 1.015]}
          />

          {/* 4 Structural Steel Corner Posts */}
          {[
            [-len / 2 + postSize / 2, -wid / 2 + postSize / 2],
            [-len / 2 + postSize / 2, wid / 2 - postSize / 2],
            [len / 2 - postSize / 2, -wid / 2 + postSize / 2],
            [len / 2 - postSize / 2, wid / 2 - postSize / 2],
          ].map(([px, pz], idx) => (
            <mesh key={idx} position={[px, 0, pz]} material={localRes.frameMat}>
              <boxGeometry args={[postSize, h, postSize]} />
            </mesh>
          ))}

          {/* Top Longitudinal Header Rails */}
          <mesh position={[0, h / 2 - 0.02, -wid / 2 + 0.02]} material={localRes.frameMat}>
            <boxGeometry args={[len, 0.04, 0.04]} />
          </mesh>
          <mesh position={[0, h / 2 - 0.02, wid / 2 - 0.02]} material={localRes.frameMat}>
            <boxGeometry args={[len, 0.04, 0.04]} />
          </mesh>

          {/* Semi-Transparent Cutaway Side, Roof & Front Walls (renderOrder=8 to prevent z-fighting with interior props) */}
          {/* Roof Panel */}
          <mesh
            position={[0, h / 2 - wallThickness / 2, 0]}
            material={localRes.wallMat}
            renderOrder={8}
          >
            <boxGeometry args={[len, wallThickness, wid]} />
          </mesh>
          {/* Left Side Wall (-Z) */}
          <mesh
            position={[0, 0, -wid / 2 + wallThickness / 2]}
            material={localRes.wallMat}
            renderOrder={8}
          >
            <boxGeometry args={[len, h, wallThickness]} />
          </mesh>
          {/* Right Side Wall (+Z) */}
          <mesh
            position={[0, 0, wid / 2 - wallThickness / 2]}
            material={localRes.wallMat}
            renderOrder={8}
          >
            <boxGeometry args={[len, h, wallThickness]} />
          </mesh>
          {/* Front End Wall (-X) */}
          <mesh
            position={[-len / 2 + wallThickness / 2, 0, 0]}
            material={localRes.wallMat}
            renderOrder={8}
          >
            <boxGeometry args={[wallThickness, h, wid]} />
          </mesh>

          {/* Articulated Twin Swinging Steel Doors on +X End (for ISO Containers) */}
          {!isWarehouseBulk && (
            <>
              {/* Left Door Leaf (hinged at +X, -Z corner) */}
              <group ref={leftDoorPivotRef} position={[len / 2, 0, -wid / 2 + 0.02]}>
                <mesh position={[0, 0, doorWid / 2]} material={localRes.doorMat}>
                  <boxGeometry args={[0.036, doorH, doorWid]} />
                </mesh>
                <mesh position={[0.026, 0, doorWid * 0.78]} material={localRes.lockBarMat}>
                  <cylinderGeometry args={[0.011, 0.011, doorH * 0.9, 8]} />
                </mesh>
              </group>

              {/* Right Door Leaf (hinged at +X, +Z corner) */}
              <group ref={rightDoorPivotRef} position={[len / 2, 0, wid / 2 - 0.02]}>
                <mesh position={[0, 0, -doorWid / 2]} material={localRes.doorMat}>
                  <boxGeometry args={[0.036, doorH, doorWid]} />
                </mesh>
                <mesh position={[0.026, 0, -doorWid * 0.78]} material={localRes.lockBarMat}>
                  <cylinderGeometry args={[0.011, 0.011, doorH * 0.9, 8]} />
                </mesh>
              </group>
            </>
          )}
        </group>
      </group>
    </group>
  );
}
