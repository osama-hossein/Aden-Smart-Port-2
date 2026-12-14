import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { ProceduralVesselTextures } from './proceduralTextures';
import type { Vessel3DModelData } from './vessel3DLogic';

interface VesselHull3DProps {
  model: Vessel3DModelData;
  xRayHull: boolean;
  /** True when tier slicer isolates hold tiers below deck (auto-hides hatch covers) */
  hideHatchCovers: boolean;
  textures: ProceduralVesselTextures;
  isDark: boolean;
  isSoftwareGl: boolean;
}

/**
 * Builds a tapered ship hull ExtrudeGeometry profile in XZ plan, extruded vertically along Y.
 * Bow points toward +X, stern toward -X, beam spans along Z.
 */
function createShipHullGeometry(length: number, beam: number, height: number): THREE.ExtrudeGeometry {
  const halfL = length / 2;
  const halfB = beam / 2;

  const shape = new THREE.Shape();
  // Start at transom stern port corner
  shape.moveTo(-halfL, -halfB * 0.78);
  shape.lineTo(-halfL + 1.8, -halfB);
  shape.lineTo(halfL - 5.2, -halfB);
  // Swept flared bow on port side
  shape.quadraticCurveTo(halfL - 1.2, -halfB * 0.82, halfL + 1.35, 0);
  // Swept flared bow on starboard side
  shape.quadraticCurveTo(halfL - 1.2, halfB * 0.82, halfL - 5.2, halfB);
  shape.lineTo(-halfL + 1.8, halfB);
  shape.lineTo(-halfL, halfB * 0.78);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 2,
    curveSegments: 16,
  });
  // ExtrudeGeometry extrudes along +Z; rotate -90° around X so plan is XZ and extrusion is +Y
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a hollow-centered deck rim (outer hull contour minus cargo hold cut-outs)
 * so the hold interiors and recessed container stacks are genuinely visible inside the ship.
 */
function createDeckCoamingGeometry(length: number, beam: number, thickness: number): THREE.ExtrudeGeometry {
  const halfL = length / 2;
  const halfB = beam / 2;

  const outer = new THREE.Shape();
  outer.moveTo(-halfL, -halfB * 0.78);
  outer.lineTo(-halfL + 1.8, -halfB);
  outer.lineTo(halfL - 5.2, -halfB);
  outer.quadraticCurveTo(halfL - 1.2, -halfB * 0.82, halfL + 1.35, 0);
  outer.quadraticCurveTo(halfL - 1.2, halfB * 0.82, halfL - 5.2, halfB);
  outer.lineTo(-halfL + 1.8, halfB);
  outer.lineTo(-halfL, halfB * 0.78);
  outer.closePath();

  // Main forward cargo hold opening (Bays 11..01)
  const mainHole = new THREE.Path();
  const hMinZ = -(halfB - 0.52);
  const hMaxZ = halfB - 0.52;
  mainHole.moveTo(-5.0, hMinZ);
  mainHole.lineTo(9.35, hMinZ);
  mainHole.lineTo(9.35, hMaxZ);
  mainHole.lineTo(-5.0, hMaxZ);
  mainHole.closePath();
  outer.holes.push(mainHole);

  // Aft Bay 13 cargo hold opening
  const aftHole = new THREE.Path();
  aftHole.moveTo(-10.8, hMinZ * 0.92);
  aftHole.lineTo(-8.0, hMinZ * 0.92);
  aftHole.lineTo(-8.0, hMaxZ * 0.92);
  aftHole.lineTo(-10.8, hMaxZ * 0.92);
  aftHole.closePath();
  outer.holes.push(aftHole);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 16,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export function VesselHull3D({
  model,
  xRayHull,
  hideHatchCovers,
  textures,
  isDark,
  isSoftwareGl,
}: VesselHull3DProps) {
  const { hullLength, hullBeam, deckY, holdFloorY, bayCentersX } = model;

  const upperHullMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const lowerHullMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const deckMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const xrayEdgesMatRef = useRef<THREE.LineBasicMaterial>(null);
  const waterMeshRef = useRef<THREE.Mesh>(null);
  const radarBarRef = useRef<THREE.Mesh>(null);

  const hatchMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#3c526e',
        roughness: 0.62,
        metalness: 0.4,
        transparent: true,
        opacity: 0.96,
      }),
    []
  );

  const geometries = useMemo(() => {
    const lowerHull = createShipHullGeometry(hullLength - 0.35, hullBeam - 0.28, 1.38);
    const upperHull = createShipHullGeometry(hullLength, hullBeam, 1.72);
    const deckRim = createDeckCoamingGeometry(hullLength + 0.14, hullBeam + 0.14, 0.24);
    const hullEdges = new THREE.EdgesGeometry(upperHull, 24);
    const lowerEdges = new THREE.EdgesGeometry(lowerHull, 28);
    return { lowerHull, upperHull, deckRim, hullEdges, lowerEdges };
  }, [hullLength, hullBeam]);

  useEffect(() => {
    return () => {
      geometries.lowerHull.dispose();
      geometries.upperHull.dispose();
      geometries.deckRim.dispose();
      geometries.hullEdges.dispose();
      geometries.lowerEdges.dispose();
      hatchMaterial.dispose();
    };
  }, [geometries, hatchMaterial]);

  // Smooth exponential damping for X-Ray Hull cutaway & subtle maritime motion
  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.08);
    const targetHullOpacity = xRayHull ? 0.16 : 1.0;
    const targetLowerOpacity = xRayHull ? 0.14 : 1.0;
    const targetHatchOpacity = xRayHull || hideHatchCovers ? 0.08 : 0.96;
    const targetEdgeOpacity = xRayHull ? 0.55 : 0.08;

    if (upperHullMatRef.current) {
      const next = THREE.MathUtils.damp(upperHullMatRef.current.opacity, targetHullOpacity, 7, dt);
      upperHullMatRef.current.opacity = next;
      upperHullMatRef.current.transparent = next < 0.99;
      upperHullMatRef.current.depthWrite = next >= 0.95;
    }
    if (lowerHullMatRef.current) {
      const next = THREE.MathUtils.damp(lowerHullMatRef.current.opacity, targetLowerOpacity, 7, dt);
      lowerHullMatRef.current.opacity = next;
      lowerHullMatRef.current.transparent = next < 0.99;
      lowerHullMatRef.current.depthWrite = next >= 0.95;
    }
    if (deckMatRef.current) {
      const next = THREE.MathUtils.damp(deckMatRef.current.opacity, xRayHull ? 0.28 : 1.0, 7, dt);
      deckMatRef.current.opacity = next;
      deckMatRef.current.transparent = next < 0.99;
      deckMatRef.current.depthWrite = next >= 0.95;
    }
    const nextHatch = THREE.MathUtils.damp(hatchMaterial.opacity, targetHatchOpacity, 8, dt);
    hatchMaterial.opacity = nextHatch;
    hatchMaterial.visible = nextHatch > 0.09;
    hatchMaterial.depthWrite = nextHatch >= 0.9;
    if (xrayEdgesMatRef.current) {
      xrayEdgesMatRef.current.opacity = THREE.MathUtils.damp(
        xrayEdgesMatRef.current.opacity,
        targetEdgeOpacity,
        7,
        dt
      );
    }

    if (!isSoftwareGl) {
      if (radarBarRef.current) {
        radarBarRef.current.rotation.y += dt * 1.4;
      }
      if (waterMeshRef.current && textures.waterNormal) {
        textures.waterNormal.offset.x = (textures.waterNormal.offset.x + dt * 0.018) % 1;
        textures.waterNormal.offset.y = (textures.waterNormal.offset.y + dt * 0.008) % 1;
      }
    }
  });

  // Bulkhead transverse dividers inside the cargo holds
  const bulkheadPositionsX = [-4.9, -2.55, -0.2, 2.15, 4.5, 6.85, 9.25];
  const holdInnerBeam = hullBeam - 1.04;

  return (
    <group>
      {/* Expansive Ocean Water Surface */}
      <mesh
        ref={waterMeshRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.04, 0]}
        receiveShadow={!isSoftwareGl}
      >
        <planeGeometry args={[280, 280, 1, 1]} />
        <meshStandardMaterial
          color={isDark ? '#071b2e' : '#0d3b66'}
          roughness={0.28}
          metalness={0.35}
          bumpMap={textures.waterNormal}
          bumpScale={0.08}
        />
      </mesh>

      {/* Subtle Wake / Waterline Foam Collar around Hull */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.4, -0.01, 0]}>
        <ringGeometry args={[hullBeam * 0.65, hullBeam * 0.88, 36]} />
        <meshBasicMaterial
          color={isDark ? '#38bdf8' : '#e0f2fe'}
          transparent
          opacity={isDark ? 0.1 : 0.22}
          depthWrite={false}
        />
      </mesh>

      {/* ================= COMPOSITE 3D VESSEL HULL ================= */}
      <group position={[0, 0, 0]}>
        {/* 1. Anti-Fouling Lower Hull (Oxide Red below waterline) */}
        <mesh
          geometry={geometries.lowerHull}
          position={[0, -1.32, 0]}
          renderOrder={xRayHull ? 4 : 1}
        >
          <meshStandardMaterial
            ref={lowerHullMatRef}
            color="#8c2626"
            roughness={0.62}
            metalness={0.22}
            side={THREE.DoubleSide}
          />
        </mesh>

        {/* 2. Bulbous Bow Nose */}
        <mesh position={[hullLength / 2 + 1.1, -0.78, 0]} rotation={[0, 0, Math.PI / 2]}>
          <capsuleGeometry args={[0.52, 0.95, 8, 16]} />
          <meshStandardMaterial
            color="#8c2626"
            roughness={0.58}
            metalness={0.25}
            transparent={xRayHull}
            opacity={xRayHull ? 0.22 : 1}
            depthWrite={!xRayHull}
          />
        </mesh>

        {/* 3. Main Midnight Navy Topsides Hull Shell */}
        <mesh
          geometry={geometries.upperHull}
          position={[0, -0.05, 0]}
          castShadow={!isSoftwareGl && !xRayHull}
          receiveShadow={!isSoftwareGl}
          renderOrder={xRayHull ? 5 : 1}
        >
          <meshStandardMaterial
            ref={upperHullMatRef}
            color="#10213b"
            map={textures.hullPlating}
            roughness={0.48}
            metalness={0.42}
            side={THREE.DoubleSide}
          />
        </mesh>

        {/* 4. X-Ray Structural Hull Wireframe Rib Overlay */}
        <lineSegments geometry={geometries.hullEdges} position={[0, -0.05, 0]} renderOrder={6}>
          <lineBasicMaterial
            ref={xrayEdgesMatRef}
            color="#c8ab6f"
            transparent
            opacity={0.08}
            depthWrite={false}
          />
        </lineSegments>

        {/* 5. Champagne Gold Sheer Livery Stripe (Port & Starboard) */}
        <mesh position={[-1.4, 1.38, hullBeam / 2 + 0.13]}>
          <boxGeometry args={[hullLength - 7.5, 0.14, 0.05]} />
          <meshStandardMaterial
            color="#c8ab6f"
            roughness={0.28}
            metalness={0.78}
            transparent={xRayHull}
            opacity={xRayHull ? 0.35 : 1}
          />
        </mesh>
        <mesh position={[-1.4, 1.38, -(hullBeam / 2 + 0.13)]}>
          <boxGeometry args={[hullLength - 7.5, 0.14, 0.05]} />
          <meshStandardMaterial
            color="#c8ab6f"
            roughness={0.28}
            metalness={0.78}
            transparent={xRayHull}
            opacity={xRayHull ? 0.35 : 1}
          />
        </mesh>

        {/* 6. Main Deck Rim with Open Cargo Hold Cutouts */}
        <mesh
          geometry={geometries.deckRim}
          position={[0, deckY - 0.12, 0]}
          receiveShadow={!isSoftwareGl}
        >
          <meshStandardMaterial
            ref={deckMatRef}
            color="#2b3d57"
            roughness={0.72}
            metalness={0.28}
          />
        </mesh>

        {/* 7. Recessed Cargo Hold Inner Tank-Top Floor (always solid for container grounding) */}
        <mesh position={[2.2, holdFloorY - 0.06, 0]} receiveShadow={!isSoftwareGl}>
          <boxGeometry args={[14.3, 0.12, holdInnerBeam]} />
          <meshStandardMaterial color="#1b2a41" roughness={0.82} metalness={0.32} />
        </mesh>
        <mesh position={[-9.4, holdFloorY - 0.06, 0]} receiveShadow={!isSoftwareGl}>
          <boxGeometry args={[2.8, 0.12, holdInnerBeam * 0.92]} />
          <meshStandardMaterial color="#1b2a41" roughness={0.82} metalness={0.32} />
        </mesh>

        {/* 8. Internal Transverse Bulkheads & Cell-Guide Frames (visible in X-Ray & Cutaway) */}
        {bulkheadPositionsX.map((bx, i) => (
          <group key={i} position={[bx, (holdFloorY + deckY) / 2, 0]}>
            <mesh>
              <boxGeometry args={[0.14, deckY - holdFloorY, holdInnerBeam]} />
              <meshStandardMaterial
                color="#263854"
                roughness={0.7}
                metalness={0.45}
                transparent={xRayHull}
                opacity={xRayHull ? 0.45 : 0.92}
              />
            </mesh>
          </group>
        ))}

        {/* 9. Removable Steel Hatch Covers over Cargo Holds (fade away in X-Ray or Hold Tier Slicing) */}
        {bayCentersX.map((b) => (
          <mesh
            key={b.bay}
            position={[b.x, deckY + 0.14, 0]}
            material={hatchMaterial}
            receiveShadow={!isSoftwareGl}
            renderOrder={3}
          >
            <boxGeometry args={[2.16, 0.14, holdInnerBeam - 0.06]} />
          </mesh>
        ))}

        {/* 10. Aft Accommodation Superstructure & Navigation Bridge */}
        <group position={[-6.55, deckY + 0.12, 0]}>
          {/* Lower Accommodation Deckhouse */}
          <mesh position={[0, 1.3, 0]} castShadow={!isSoftwareGl} receiveShadow={!isSoftwareGl}>
            <boxGeometry args={[2.65, 2.6, hullBeam - 1.1]} />
            <meshStandardMaterial color="#e6ebf3" roughness={0.52} metalness={0.14} />
          </mesh>
          {/* Upper Crew Block */}
          <mesh position={[0.1, 3.15, 0]} castShadow={!isSoftwareGl}>
            <boxGeometry args={[2.15, 1.1, hullBeam - 1.75]} />
            <meshStandardMaterial color="#eef2f8" roughness={0.48} metalness={0.14} />
          </mesh>
          {/* Wide Navigation Bridge & Wings */}
          <mesh position={[0.35, 3.92, 0]} castShadow={!isSoftwareGl}>
            <boxGeometry args={[1.45, 0.62, hullBeam + 0.4]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.4} metalness={0.18} />
          </mesh>
          {/* Dark Tinted Bridge Panoramic Windows */}
          <mesh position={[1.09, 3.98, 0]}>
            <boxGeometry args={[0.04, 0.28, hullBeam - 0.35]} />
            <meshStandardMaterial color="#09111f" roughness={0.12} metalness={0.88} />
          </mesh>
          {/* Bridge Wing Side Windows */}
          <mesh position={[0.35, 3.98, (hullBeam + 0.41) / 2]}>
            <boxGeometry args={[1.2, 0.26, 0.03]} />
            <meshStandardMaterial color="#09111f" roughness={0.12} metalness={0.88} />
          </mesh>
          <mesh position={[0.35, 3.98, -(hullBeam + 0.41) / 2]}>
            <boxGeometry args={[1.2, 0.26, 0.03]} />
            <meshStandardMaterial color="#09111f" roughness={0.12} metalness={0.88} />
          </mesh>
          {/* Funnel / Smokestack (Midnight Navy + Champagne Gold Band) */}
          <mesh position={[-0.78, 3.65, 0]} castShadow={!isSoftwareGl}>
            <boxGeometry args={[1.15, 1.85, 1.4]} />
            <meshStandardMaterial color="#0f1f38" roughness={0.45} metalness={0.4} />
          </mesh>
          <mesh position={[-0.78, 4.15, 0]}>
            <boxGeometry args={[1.19, 0.34, 1.44]} />
            <meshStandardMaterial color="#c8ab6f" roughness={0.28} metalness={0.78} />
          </mesh>
          {/* Exhaust Uptakes */}
          <mesh position={[-0.78, 4.72, -0.25]}>
            <cylinderGeometry args={[0.16, 0.18, 0.36, 12]} />
            <meshStandardMaterial color="#334155" roughness={0.35} metalness={0.82} />
          </mesh>
          <mesh position={[-0.78, 4.72, 0.25]}>
            <cylinderGeometry args={[0.16, 0.18, 0.36, 12]} />
            <meshStandardMaterial color="#334155" roughness={0.35} metalness={0.82} />
          </mesh>
          {/* Radar Mast & Rotating X-Band Scanner */}
          <mesh position={[0.45, 4.85, 0]}>
            <cylinderGeometry args={[0.07, 0.12, 1.35, 10]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.35} metalness={0.7} />
          </mesh>
          <mesh ref={radarBarRef} position={[0.45, 5.52, 0]}>
            <boxGeometry args={[0.14, 0.09, 1.05]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.3} metalness={0.45} />
          </mesh>
          {/* Twin Orange Free-Fall / Davit Lifeboats */}
          <mesh position={[-0.1, 1.45, (hullBeam - 0.8) / 2]} rotation={[0, 0, Math.PI / 2]}>
            <capsuleGeometry args={[0.2, 0.85, 6, 12]} />
            <meshStandardMaterial color="#ea580c" roughness={0.4} metalness={0.18} />
          </mesh>
          <mesh position={[-0.1, 1.45, -(hullBeam - 0.8) / 2]} rotation={[0, 0, Math.PI / 2]}>
            <capsuleGeometry args={[0.2, 0.85, 6, 12]} />
            <meshStandardMaterial color="#ea580c" roughness={0.4} metalness={0.18} />
          </mesh>
        </group>

        {/* 11. Forecastle Breakwater, Anchor Winch & Foremast at Bow */}
        <group position={[hullLength / 2 - 2.2, deckY + 0.14, 0]}>
          {/* Wave Breakwater Shield */}
          <mesh position={[-0.9, 0.36, 0]} rotation={[0, 0, -0.22]}>
            <boxGeometry args={[0.16, 0.72, hullBeam - 1.5]} />
            <meshStandardMaterial color="#1d304f" roughness={0.55} metalness={0.45} />
          </mesh>
          {/* Foremast */}
          <mesh position={[1.4, 1.15, 0]}>
            <cylinderGeometry args={[0.05, 0.09, 2.3, 10]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.4} metalness={0.6} />
          </mesh>
          {/* Windlass Drum */}
          <mesh position={[0.55, 0.24, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.22, 0.22, 1.65, 12]} />
            <meshStandardMaterial color="#334155" roughness={0.45} metalness={0.75} />
          </mesh>
        </group>
      </group>
    </group>
  );
}
