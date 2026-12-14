import { useEffect, useMemo, useRef } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import {
  getYardItemColorHex,
  type YardCargoItem3D,
  type YardColorMode,
} from './yard3DLogic';
import type { ProceduralYardTextures } from './yardProceduralTextures';
import { OpenYardContainerInspector3D } from './OpenYardContainerInspector3D';

export interface YardCargoInstanced3DProps {
  items: YardCargoItem3D[];
  colorMode: YardColorMode;
  activeTerminalFilter: 'ALL' | 'ACT' | 'MW' | 'OH';
  selectedItemId: string | null;
  canInspectSelectedInterior: boolean;
  onSelectItem: (item: YardCargoItem3D | null) => void;
  textures: ProceduralYardTextures;
  isSoftwareGl: boolean;
}

// Pre-allocated math helpers outside render loop (Zero GC)
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _dimTarget = new THREE.Color('#1e293b');
const _selectTint = new THREE.Color('#fde68a');

interface InstancedPoolProps {
  poolItems: YardCargoItem3D[];
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  colorMode: YardColorMode;
  activeTerminalFilter: 'ALL' | 'ACT' | 'MW' | 'OH';
  selectedItemId: string | null;
  hideSelectedInstance: boolean;
  onSelectItem: (item: YardCargoItem3D | null) => void;
  isSoftwareGl: boolean;
}

function InstancedCargoPool({
  poolItems,
  geometry,
  material,
  colorMode,
  activeTerminalFilter,
  selectedItemId,
  hideSelectedInstance,
  onSelectItem,
  isSoftwareGl,
}: InstancedPoolProps) {
  const meshRef = useRef<THREE.InstancedMesh>(null);

  // Sync instance transforms (matrices); hide ONLY the actively inspected exterior instance
  // when interior inspection is authorized so it is seamlessly replaced by OpenYardContainerInspector3D.
  // Unauthorized roles keep the exterior container physically sealed in-place.
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh || poolItems.length === 0) return;

    for (let i = 0; i < poolItems.length; i++) {
      const item = poolItems[i];
      if (item.id === selectedItemId && hideSelectedInstance) {
        _dummy.position.set(0, -120, 0);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(0, 0, 0);
      } else {
        _dummy.position.set(item.position[0], item.position[1], item.position[2]);
        _dummy.rotation.set(0, item.rotationY, 0);
        _dummy.scale.set(item.dimensions[0], item.dimensions[1], item.dimensions[2]);
      }
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
    }

    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [poolItems, selectedItemId, hideSelectedInstance]);

  // Sync per-instance dynamic colors whenever colorMode, zone focus, or selection changes
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh || poolItems.length === 0) return;

    for (let i = 0; i < poolItems.length; i++) {
      const item = poolItems[i];
      _color.set(getYardItemColorHex(item, colorMode));

      if (item.id === selectedItemId) {
        _color.lerp(_selectTint, 0.35);
      } else if (
        activeTerminalFilter !== 'ALL' &&
        item.terminalCode !== activeTerminalFilter
      ) {
        // Softly de-emphasize out-of-focus terminals while keeping all blocks clickable
        _color.lerp(_dimTarget, 0.55);
      } else if (selectedItemId !== null) {
        // Subtle focus attenuation on surrounding exterior units while inspecting a selected container
        _color.lerp(_dimTarget, 0.22);
      }

      mesh.setColorAt(i, _color);
    }

    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
  }, [poolItems, colorMode, activeTerminalFilter, selectedItemId]);

  if (poolItems.length === 0) return null;

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.instanceId === undefined) return;
    const hit = poolItems[e.instanceId];
    if (hit) {
      onSelectItem(hit.id === selectedItemId ? null : hit);
    }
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

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, poolItems.length]}
      castShadow={!isSoftwareGl}
      receiveShadow={!isSoftwareGl}
      frustumCulled={false}
      onClick={handleClick}
      onPointerOver={handlePointerOver}
      onPointerOut={handlePointerOut}
    />
  );
}

/**
 * Renders all stored yard containers (40ft & 20ft) and warehouse bulk cargo stacks
 * across Aden Port in 3 InstancedMesh draw calls for consistent 60fps performance.
 */
export function YardCargoInstanced3D({
  items,
  colorMode,
  activeTerminalFilter,
  selectedItemId,
  canInspectSelectedInterior,
  onSelectItem,
  textures,
  isSoftwareGl,
}: YardCargoInstanced3DProps) {
  const { items40, items20, itemsBulk } = useMemo(() => {
    const c40: YardCargoItem3D[] = [];
    const c20: YardCargoItem3D[] = [];
    const bulk: YardCargoItem3D[] = [];
    for (const item of items) {
      if (item.kind === 'container_40') c40.push(item);
      else if (item.kind === 'container_20') c20.push(item);
      else bulk.push(item);
    }
    return { items40: c40, items20: c20, itemsBulk: bulk };
  }, [items]);

  // Shared unit box geometry + PBR materials (disposed cleanly on unmount)
  const resources = useMemo(() => {
    const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);

    const containerMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: textures.containerAlbedo,
      bumpMap: textures.containerBump,
      bumpScale: 0.035,
      roughness: 0.46,
      metalness: 0.34,
    });

    const bulkMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: textures.bulkCrateAlbedo,
      roughness: 0.72,
      metalness: 0.12,
    });

    return {
      unitBoxGeo,
      containerMat,
      bulkMat,
    };
  }, [textures]);

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') {
        document.body.style.cursor = 'auto';
      }
      resources.unitBoxGeo.dispose();
      resources.containerMat.dispose();
      resources.bulkMat.dispose();
    };
  }, [resources]);

  const selectedItem = useMemo(
    () => items.find((i) => i.id === selectedItemId) ?? null,
    [items, selectedItemId]
  );

  const allowOpenInterior = Boolean(selectedItem && canInspectSelectedInterior);

  return (
    <group>
      {/* Pool 1: 40ft Yard Containers (Exterior Only — 1 draw call) */}
      <InstancedCargoPool
        poolItems={items40}
        geometry={resources.unitBoxGeo}
        material={resources.containerMat}
        colorMode={colorMode}
        activeTerminalFilter={activeTerminalFilter}
        selectedItemId={selectedItemId}
        hideSelectedInstance={allowOpenInterior}
        onSelectItem={onSelectItem}
        isSoftwareGl={isSoftwareGl}
      />

      {/* Pool 2: 20ft Containers & Oil Harbor ISO Tanks (Exterior Only — 1 draw call) */}
      <InstancedCargoPool
        poolItems={items20}
        geometry={resources.unitBoxGeo}
        material={resources.containerMat}
        colorMode={colorMode}
        activeTerminalFilter={activeTerminalFilter}
        selectedItemId={selectedItemId}
        hideSelectedInstance={allowOpenInterior}
        onSelectItem={onSelectItem}
        isSoftwareGl={isSoftwareGl}
      />

      {/* Pool 3: Covered Warehouse Palletized Crates & Bulk Grain Lots (Exterior Only — 1 draw call) */}
      <InstancedCargoPool
        poolItems={itemsBulk}
        geometry={resources.unitBoxGeo}
        material={resources.bulkMat}
        colorMode={colorMode}
        activeTerminalFilter={activeTerminalFilter}
        selectedItemId={selectedItemId}
        hideSelectedInstance={allowOpenInterior}
        onSelectItem={onSelectItem}
        isSoftwareGl={isSoftwareGl}
      />

      {/* Sealed Selection Outline when interior inspection is restricted by RBAC */}
      {selectedItem && !allowOpenInterior && (
        <mesh
          position={selectedItem.position}
          rotation={[0, selectedItem.rotationY, 0]}
        >
          <boxGeometry
            args={[
              selectedItem.dimensions[0] + 0.08,
              selectedItem.dimensions[1] + 0.08,
              selectedItem.dimensions[2] + 0.08,
            ]}
          />
          <meshBasicMaterial color="#f59e0b" wireframe transparent opacity={0.95} />
        </mesh>
      )}

      {/* Targeted On-Demand Open Container & Interior 3D Cargo Inspector (Mounted ONLY when authorized) */}
      {selectedItem && allowOpenInterior && (
        <OpenYardContainerInspector3D
          key={selectedItem.id}
          item={selectedItem}
          colorHex={getYardItemColorHex(selectedItem, colorMode)}
          textures={textures}
          onClose={() => onSelectItem(null)}
        />
      )}
    </group>
  );
}
