import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { CargoProps3D } from './CargoProps3D';
import type { ProceduralVesselTextures } from './proceduralTextures';
import {
  getContainerColorHex,
  isContainerVisibleForTierSlice,
  type Container3DItem,
  type ContainerColorMode,
} from './vessel3DLogic';

interface ContainerStack3DProps {
  containers: Container3DItem[];
  colorMode: ContainerColorMode;
  selectedTierCap: number;
  isolateSingleTier: boolean;
  selectedContainerId: string | null;
  canInspectSelectedInterior: boolean;
  onSelectContainer: (container: Container3DItem | null) => void;
  textures: ProceduralVesselTextures;
  deckY: number;
  hullBeam: number;
  isSoftwareGl: boolean;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

interface SelectedOpenContainerProps {
  item: Container3DItem;
  colorHex: string;
  textures: ProceduralVesselTextures;
  deckY: number;
  hullBeam: number;
  onClose: () => void;
}

/**
 * Animated "Open Container" inspection unit:
 * Smoothly slides out of its Bay-Row-Tier stack, turns outer walls semi-transparent,
 * illuminates its structural frame, and reveals multi-part 3D cargo props inside.
 */
function SelectedOpenContainer({
  item,
  colorHex,
  textures,
  deckY,
  hullBeam,
  onClose,
}: SelectedOpenContainerProps) {
  const groupRef = useRef<THREE.Group>(null);
  const wallMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const [len, h, wid] = item.dimensions;

  const targetPos = useMemo<[number, number, number]>(() => {
    const [bx, by] = item.position;
    const outZ = item.extractSide * (hullBeam / 2 + 2.15);
    const outY = Math.max(by + 0.55, deckY + 1.55);
    return [bx, outY, outZ];
  }, [item.position, item.extractSide, hullBeam, deckY]);

  const frameEdgesGeo = useMemo(() => {
    const box = new THREE.BoxGeometry(len + 0.02, h + 0.02, wid + 0.02);
    const edges = new THREE.EdgesGeometry(box);
    box.dispose();
    return edges;
  }, [len, h, wid]);

  useEffect(() => {
    if (groupRef.current) {
      groupRef.current.position.set(
        item.position[0],
        item.position[1],
        item.position[2]
      );
    }
    if (wallMatRef.current) {
      wallMatRef.current.opacity = 0.96;
    }
  }, [item.id, item.position]);

  useEffect(() => {
    return () => {
      frameEdgesGeo.dispose();
    };
  }, [frameEdgesGeo]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.08);
    if (groupRef.current) {
      groupRef.current.position.x = THREE.MathUtils.damp(
        groupRef.current.position.x,
        targetPos[0],
        6.5,
        dt
      );
      groupRef.current.position.y = THREE.MathUtils.damp(
        groupRef.current.position.y,
        targetPos[1],
        6.5,
        dt
      );
      groupRef.current.position.z = THREE.MathUtils.damp(
        groupRef.current.position.z,
        targetPos[2],
        6.5,
        dt
      );
      // Slight upscale during inspection so interior props read crisply
      const s = THREE.MathUtils.damp(groupRef.current.scale.x, 1.38, 6.5, dt);
      groupRef.current.scale.setScalar(s);
    }
    if (wallMatRef.current) {
      wallMatRef.current.opacity = THREE.MathUtils.damp(
        wallMatRef.current.opacity,
        0.2,
        6,
        dt
      );
    }
  });

  // Subtle dashed extraction rail connecting original slot to extracted position
  const railLineGeo = useMemo(() => {
    const pts = [
      new THREE.Vector3(item.position[0], item.position[1], item.position[2]),
      new THREE.Vector3(targetPos[0], targetPos[1], targetPos[2]),
    ];
    return new THREE.BufferGeometry().setFromPoints(pts);
  }, [item.position, targetPos]);

  useEffect(() => {
    return () => {
      railLineGeo.dispose();
    };
  }, [railLineGeo]);

  return (
    <>
      {/* Guide line back to exact Bay-Row-Tier stowage slot */}
      <lineSegments geometry={railLineGeo}>
        <lineBasicMaterial color="#c8ab6f" transparent opacity={0.55} />
      </lineSegments>

      {/* Ghost outline marker in original slot */}
      <mesh position={item.position}>
        <boxGeometry args={[len, h, wid]} />
        <meshBasicMaterial color="#c8ab6f" wireframe transparent opacity={0.45} />
      </mesh>

      {/* Extracted Semi-Transparent Open Container with 3D Cargo Props Inside */}
      <group
        ref={groupRef}
        position={item.position}
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
      >
        {/* Solid steel container floor deck */}
        <mesh position={[0, -h / 2 + 0.02, 0]}>
          <boxGeometry args={[len - 0.04, 0.04, wid - 0.04]} />
          <meshStandardMaterial color="#1e293b" roughness={0.78} metalness={0.4} />
        </mesh>

        {/* Stylized 3D Cargo Props grounded inside container */}
        <CargoProps3D propType={item.interiorPropType} dimensions={item.dimensions} />

        {/* Semi-transparent corrugated container shell */}
        <mesh renderOrder={8}>
          <boxGeometry args={[len, h, wid]} />
          <meshStandardMaterial
            ref={wallMatRef}
            color={colorHex}
            map={textures.containerAlbedo}
            bumpMap={textures.containerBump}
            bumpScale={0.02}
            roughness={0.42}
            metalness={0.28}
            transparent
            opacity={0.22}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>

        {/* Crisp Champagne Gold Corner Structural Frame */}
        <lineSegments geometry={frameEdgesGeo} renderOrder={9}>
          <lineBasicMaterial color="#dfd0ae" transparent opacity={0.95} />
        </lineSegments>

        {/* Reefer refrigeration front grille accent */}
        {item.isReefer && (
          <mesh position={[-len / 2 - 0.015, 0, 0]}>
            <boxGeometry args={[0.03, h * 0.78, wid * 0.78]} />
            <meshStandardMaterial color="#f1f5f9" roughness={0.35} metalness={0.55} />
          </mesh>
        )}
      </group>
    </>
  );
}

export function ContainerStack3D({
  containers,
  colorMode,
  selectedTierCap,
  isolateSingleTier,
  selectedContainerId,
  canInspectSelectedInterior,
  onSelectContainer,
  textures,
  deckY,
  hullBeam,
  isSoftwareGl,
}: ContainerStack3DProps) {
  const instancedRef = useRef<THREE.InstancedMesh>(null);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const visibleContainers = useMemo(
    () =>
      containers.filter((c) =>
        isContainerVisibleForTierSlice(c.tierIndex, selectedTierCap, isolateSingleTier)
      ),
    [containers, selectedTierCap, isolateSingleTier]
  );

  const selectedItem = useMemo(
    () => containers.find((c) => c.id === selectedContainerId) ?? null,
    [containers, selectedContainerId]
  );

  const allowOpenInterior = Boolean(selectedItem && canInspectSelectedInterior);

  // Shared unit box geometry for InstancedMesh (scaled per container dimensions)
  const unitBoxGeo = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  useEffect(() => {
    return () => {
      unitBoxGeo.dispose();
    };
  }, [unitBoxGeo]);

  // Update cursor on hover
  useEffect(() => {
    document.body.style.cursor = hoveredIndex !== null ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hoveredIndex]);

  // Populate InstancedMesh transforms & per-instance color coding
  useEffect(() => {
    const mesh = instancedRef.current;
    if (!mesh) return;

    visibleContainers.forEach((item, idx) => {
      const isSelected = item.id === selectedContainerId;
      if (isSelected && allowOpenInterior) {
        // Hide exterior instance ONLY while SelectedOpenContainer renders it extracted & open
        _dummy.position.set(0, -100, 0);
        _dummy.scale.set(0, 0, 0);
      } else {
        _dummy.position.set(item.position[0], item.position[1], item.position[2]);
        const hoverScale = hoveredIndex === idx ? 1.03 : 1.0;
        _dummy.scale.set(
          item.dimensions[0] * hoverScale,
          item.dimensions[1] * hoverScale,
          item.dimensions[2] * hoverScale
        );
      }
      _dummy.rotation.set(0, 0, 0);
      _dummy.updateMatrix();
      mesh.setMatrixAt(idx, _dummy.matrix);

      const baseHex = getContainerColorHex(item, colorMode);
      _color.set(baseHex);
      // Slight tint variation per container for visual richness & hovered highlight
      if (hoveredIndex === idx && !isSelected) {
        _color.offsetHSL(0, 0.04, 0.14);
      } else {
        const shade = ((item.bayIndex * 7 + item.rowIndex * 3 + item.tierIndex * 5) % 5 - 2) * 0.018;
        _color.offsetHSL(0, 0, shade);
      }
      mesh.setColorAt(idx, _color);
    });

    mesh.count = visibleContainers.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
    mesh.computeBoundingSphere();
  }, [visibleContainers, colorMode, selectedContainerId, allowOpenInterior, hoveredIndex]);

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.instanceId === undefined) return;
    const item = visibleContainers[e.instanceId];
    if (!item) return;
    onSelectContainer(item.id === selectedContainerId ? null : item);
  };

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (e.instanceId !== undefined && e.instanceId !== hoveredIndex) {
      setHoveredIndex(e.instanceId);
    }
  };

  const handlePointerOut = () => {
    setHoveredIndex(null);
  };

  const hoveredItem =
    hoveredIndex !== null && visibleContainers[hoveredIndex]?.id !== selectedContainerId
      ? visibleContainers[hoveredIndex]
      : null;

  return (
    <group>
      {/* Single-draw-call InstancedMesh for all stacked Bay-Row-Tier containers */}
      <instancedMesh
        key={visibleContainers.length}
        ref={instancedRef}
        args={[unitBoxGeo, undefined, Math.max(1, visibleContainers.length)]}
        castShadow={!isSoftwareGl}
        receiveShadow={!isSoftwareGl}
        frustumCulled={false}
        onClick={handleClick}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
      >
        <meshStandardMaterial
          map={textures.containerAlbedo}
          bumpMap={textures.containerBump}
          bumpScale={0.03}
          roughness={0.52}
          metalness={0.28}
        />
      </instancedMesh>

      {/* Crisp Hover Highlight Frame */}
      {hoveredItem && (
        <mesh position={hoveredItem.position}>
          <boxGeometry
            args={[
              hoveredItem.dimensions[0] + 0.06,
              hoveredItem.dimensions[1] + 0.06,
              hoveredItem.dimensions[2] + 0.06,
            ]}
          />
          <meshBasicMaterial color="#dfd0ae" wireframe transparent opacity={0.9} />
        </mesh>
      )}

      {/* Sealed Selection Outline when role lacks interior inspection clearance */}
      {selectedItem && !allowOpenInterior && (
        <mesh position={selectedItem.position}>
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

      {/* Selected "Open Container" Mode with Slide-Out & 3D Cargo Props (Authorized Roles ONLY) */}
      {selectedItem && allowOpenInterior && (
        <SelectedOpenContainer
          item={selectedItem}
          colorHex={getContainerColorHex(selectedItem, colorMode)}
          textures={textures}
          deckY={deckY}
          hullBeam={hullBeam}
          onClose={() => onSelectContainer(null)}
        />
      )}
    </group>
  );
}
