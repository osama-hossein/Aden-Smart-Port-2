import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { YardBlockSpec } from './yard3DLogic';
import type { ProceduralYardTextures } from './yardProceduralTextures';

export interface PortInfrastructure3DProps {
  blocks: YardBlockSpec[];
  textures: ProceduralYardTextures;
  cutawayRoofs: boolean;
  isDark: boolean;
  isSoftwareGl: boolean;
}

function createTerminalBannerTexture(title: string, subtitle: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0c182d';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 504, 120);
    ctx.fillStyle = accentHex;
    ctx.fillRect(4, 4, 14, 120);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(title, 34, 58);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 22px monospace';
    ctx.fillText(subtitle, 34, 98);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Composite 8-part Ship-to-Shore (STS) Post-Panamax Gantry Crane */
function StsGantryCrane({ position, isSoftwareGl }: { position: [number, number, number]; isSoftwareGl: boolean }) {
  return (
    <group position={position}>
      {/* Portal Bogies on Quay Rails */}
      <mesh position={[-1.05, 0.25, -1.25]} castShadow={!isSoftwareGl}>
        <boxGeometry args={[0.45, 0.5, 0.7]} />
        <meshStandardMaterial color="#1e293b" roughness={0.65} metalness={0.5} />
      </mesh>
      <mesh position={[1.05, 0.25, -1.25]} castShadow={!isSoftwareGl}>
        <boxGeometry args={[0.45, 0.5, 0.7]} />
        <meshStandardMaterial color="#1e293b" roughness={0.65} metalness={0.5} />
      </mesh>
      <mesh position={[-1.05, 0.25, 1.25]} castShadow={!isSoftwareGl}>
        <boxGeometry args={[0.45, 0.5, 0.7]} />
        <meshStandardMaterial color="#1e293b" roughness={0.65} metalness={0.5} />
      </mesh>
      <mesh position={[1.05, 0.25, 1.25]} castShadow={!isSoftwareGl}>
        <boxGeometry args={[0.45, 0.5, 0.7]} />
        <meshStandardMaterial color="#1e293b" roughness={0.65} metalness={0.5} />
      </mesh>

      {/* 4 Main Vertical Steel Portal Legs */}
      {([
        [-1.0, 2.7, -1.2],
        [1.0, 2.7, -1.2],
        [-1.0, 2.7, 1.2],
        [1.0, 2.7, 1.2],
      ] as [number, number, number][]).map((p, idx) => (
        <mesh key={idx} position={p} castShadow={!isSoftwareGl}>
          <boxGeometry args={[0.24, 5.0, 0.24]} />
          <meshStandardMaterial color="#b45309" roughness={0.42} metalness={0.35} />
        </mesh>
      ))}

      {/* Upper Cross Frame & Machinery House */}
      <mesh position={[0, 4.4, 0]} castShadow={!isSoftwareGl}>
        <boxGeometry args={[2.3, 0.35, 2.7]} />
        <meshStandardMaterial color="#c8ab6f" roughness={0.4} metalness={0.4} />
      </mesh>
      <mesh position={[0, 5.15, -0.45]} castShadow={!isSoftwareGl}>
        <boxGeometry args={[1.65, 0.95, 1.65]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.5} metalness={0.2} />
      </mesh>

      {/* Cantilever Seaward Boom Extending over Harbor */}
      <mesh position={[0, 4.1, 2.6]} castShadow={!isSoftwareGl}>
        <boxGeometry args={[0.85, 0.32, 7.8]} />
        <meshStandardMaterial color="#d97706" roughness={0.4} metalness={0.4} />
      </mesh>

      {/* A-Frame Apex & Forestay Tension Cables */}
      <mesh position={[0, 6.2, 0.4]} rotation={[0.42, 0, 0]}>
        <boxGeometry args={[0.16, 2.5, 0.16]} />
        <meshStandardMaterial color="#b45309" roughness={0.45} metalness={0.45} />
      </mesh>
      <mesh position={[0, 5.35, 3.1]} rotation={[-1.08, 0, 0]}>
        <cylinderGeometry args={[0.04, 0.04, 5.6, 6]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.3} metalness={0.8} />
      </mesh>

      {/* Operator Cab & Container Spreader */}
      <mesh position={[0, 3.65, 3.8]}>
        <boxGeometry args={[0.58, 0.45, 0.72]} />
        <meshStandardMaterial color="#0f172a" roughness={0.25} metalness={0.7} />
      </mesh>
      <mesh position={[0, 2.5, 3.8]}>
        <boxGeometry args={[1.25, 0.14, 0.65]} />
        <meshStandardMaterial color="#facc15" roughness={0.45} metalness={0.3} />
      </mesh>
    </group>
  );
}

/** Composite Rubber-Tired Gantry (RTG) Yard Crane straddling a container block */
function RtgYardCrane({ position, isSoftwareGl }: { position: [number, number, number]; isSoftwareGl: boolean }) {
  return (
    <group position={position}>
      {/* Tire Bogie Beams */}
      <mesh position={[0, 0.22, -2.95]} castShadow={!isSoftwareGl}>
        <boxGeometry args={[1.65, 0.42, 0.36]} />
        <meshStandardMaterial color="#1e293b" roughness={0.75} metalness={0.3} />
      </mesh>
      <mesh position={[0, 0.22, 2.95]} castShadow={!isSoftwareGl}>
        <boxGeometry args={[1.65, 0.42, 0.36]} />
        <meshStandardMaterial color="#1e293b" roughness={0.75} metalness={0.3} />
      </mesh>
      {/* Vertical Straddle Columns */}
      {([
        [-0.55, 2.0, -2.95],
        [0.55, 2.0, -2.95],
        [-0.55, 2.0, 2.95],
        [0.55, 2.0, 2.95],
      ] as [number, number, number][]).map((p, idx) => (
        <mesh key={idx} position={p} castShadow={!isSoftwareGl}>
          <boxGeometry args={[0.18, 3.4, 0.2]} />
          <meshStandardMaterial color="#0284c7" roughness={0.42} metalness={0.35} />
        </mesh>
      ))}
      {/* Overhead Bridge Girder */}
      <mesh position={[0, 3.72, 0]} castShadow={!isSoftwareGl}>
        <boxGeometry args={[1.35, 0.34, 6.2]} />
        <meshStandardMaterial color="#0369a1" roughness={0.38} metalness={0.42} />
      </mesh>
      {/* Trolley & Yellow Spreader */}
      <mesh position={[0, 3.42, -0.5]}>
        <boxGeometry args={[0.9, 0.28, 1.1]} />
        <meshStandardMaterial color="#f59e0b" roughness={0.4} metalness={0.4} />
      </mesh>
    </group>
  );
}

/** Composite Cylindrical Steel Grain Silo Tower */
function GrainSiloTower({ position, isSoftwareGl }: { position: [number, number, number]; isSoftwareGl: boolean }) {
  return (
    <group position={position}>
      {/* Concrete Plinth */}
      <mesh position={[0, 0.22, 0]} receiveShadow={!isSoftwareGl}>
        <cylinderGeometry args={[1.42, 1.48, 0.44, 20]} />
        <meshStandardMaterial color="#475569" roughness={0.85} metalness={0.1} />
      </mesh>
      {/* Main Galvanized Silo Cylinder */}
      <mesh position={[0, 2.65, 0]} castShadow={!isSoftwareGl} receiveShadow={!isSoftwareGl}>
        <cylinderGeometry args={[1.32, 1.32, 4.45, 24]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.36} metalness={0.58} />
      </mesh>
      {/* Reinforcement Steel Rings */}
      {[1.3, 2.6, 3.9].map((ry) => (
        <mesh key={ry} position={[0, ry, 0]}>
          <cylinderGeometry args={[1.35, 1.35, 0.1, 24]} />
          <meshStandardMaterial color="#64748b" roughness={0.45} metalness={0.65} />
        </mesh>
      ))}
      {/* Conical Roof Cap */}
      <mesh position={[0, 5.4, 0]} castShadow={!isSoftwareGl}>
        <coneGeometry args={[1.38, 1.1, 24]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.32} metalness={0.65} />
      </mesh>
    </group>
  );
}

/** Composite Refined Petroleum Storage Tank for Oil Harbor */
function OilStorageTank({ position, isSoftwareGl }: { position: [number, number, number]; isSoftwareGl: boolean }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.14, 0]}>
        <cylinderGeometry args={[1.95, 2.02, 0.28, 24]} />
        <meshStandardMaterial color="#475569" roughness={0.85} metalness={0.1} />
      </mesh>
      <mesh position={[0, 1.48, 0]} castShadow={!isSoftwareGl} receiveShadow={!isSoftwareGl}>
        <cylinderGeometry args={[1.86, 1.86, 2.42, 24]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.35} metalness={0.48} />
      </mesh>
      {/* Safety Hazard Stripe Band */}
      <mesh position={[0, 2.22, 0]}>
        <cylinderGeometry args={[1.88, 1.88, 0.24, 24]} />
        <meshStandardMaterial color="#dc2626" roughness={0.45} metalness={0.25} />
      </mesh>
      {/* Domed Tank Roof */}
      <mesh position={[0, 2.72, 0]}>
        <cylinderGeometry args={[1.55, 1.88, 0.3, 24]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.38} metalness={0.5} />
      </mesh>
    </group>
  );
}

export function PortInfrastructure3D({
  blocks,
  textures,
  cutawayRoofs,
  isDark,
  isSoftwareGl,
}: PortInfrastructure3DProps) {
  const waterRef = useRef<THREE.Mesh>(null);

  const banners = useMemo(() => {
    return {
      act: createTerminalBannerTexture('ACT CONTAINER TERMINAL', 'BLOCKS A–E · 16m DRAFT', '#c8ab6f'),
      mw: createTerminalBannerTexture("MA'ALLA TERMINAL", 'SHED 03 · GRAIN SILOS · BLOCK F', '#38bdf8'),
      oh: createTerminalBannerTexture('ADEN OIL HARBOR', 'LIQUID BULK & HAZMAT JETTY', '#f87171'),
    };
  }, []);

  useEffect(() => {
    return () => {
      banners.act.dispose();
      banners.mw.dispose();
      banners.oh.dispose();
    };
  }, [banners]);

  useFrame((_, rawDelta) => {
    if (isSoftwareGl || !waterRef.current) return;
    const dt = Math.min(rawDelta, 0.06);
    textures.waterNormal.offset.x += dt * 0.018;
    textures.waterNormal.offset.y += dt * 0.01;
  });

  return (
    <group>
      {/* Extended Aden Harbor Ocean Surface (extends well into horizon fog) */}
      <mesh
        ref={waterRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.55, 22]}
        receiveShadow={!isSoftwareGl}
      >
        <planeGeometry args={[260, 220]} />
        <meshStandardMaterial
          color={isDark ? '#071b30' : '#0f4c75'}
          roughness={0.24}
          metalness={0.32}
          bumpMap={textures.waterNormal}
          bumpScale={0.04}
        />
      </mesh>

      {/* Distant Aden Coastal Volcanic / Sandstone Hinterland Terrain (Natural Perimeter, No Boxed Walls) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-4, -0.45, -62]}>
        <planeGeometry args={[260, 88]} />
        <meshStandardMaterial color={isDark ? '#1c2432' : '#9c8f7a'} roughness={0.95} metalness={0.02} />
      </mesh>
      {[
        { pos: [-48, 2.2, -38] as [number, number, number], r: 14, h: 7.5 },
        { pos: [-16, 1.8, -42] as [number, number, number], r: 16, h: 6.2 },
        { pos: [22, 2.4, -40] as [number, number, number], r: 15, h: 7.8 },
        { pos: [48, 1.9, -34] as [number, number, number], r: 13, h: 5.8 },
      ].map((hill, idx) => (
        <mesh key={idx} position={hill.pos}>
          <coneGeometry args={[hill.r, hill.h, 7]} />
          <meshStandardMaterial color={isDark ? '#1e293b' : '#8b7d6b'} roughness={0.94} metalness={0.03} />
        </mesh>
      ))}

      {/* ======================== ACT CONTAINER TERMINAL & MA'ALLA MAIN LAND APRON ======================== */}
      <group>
        {/* Main Port Concrete Quay Slab (ACT + Ma'alla Continuous Shoreline) */}
        <mesh position={[1.5, -0.22, -9.8]} receiveShadow={!isSoftwareGl}>
          <boxGeometry args={[56, 0.72, 27.6]} />
          <meshStandardMaterial
            map={textures.tarmacAlbedo}
            color={isDark ? '#475569' : '#8c99ab'}
            roughness={0.86}
            metalness={0.08}
          />
        </mesh>

        {/* Quay Coping Wall & Seaward Concrete Edge */}
        <mesh position={[1.5, -0.1, 4.15]} receiveShadow={!isSoftwareGl}>
          <boxGeometry args={[56.4, 0.96, 0.45]} />
          <meshStandardMaterial color="#64748b" roughness={0.78} metalness={0.12} />
        </mesh>

        {/* Yellow Quay Safety Line */}
        <mesh position={[1.5, 0.155, 3.65]}>
          <boxGeometry args={[55.4, 0.02, 0.16]} />
          <meshStandardMaterial color="#eab308" roughness={0.6} metalness={0.1} />
        </mesh>

        {/* Quay Crane Steel Rail Tracks (ACT) */}
        {[-0.2, 2.2].map((zRail, idx) => (
          <mesh key={idx} position={[-11.5, 0.16, zRail]}>
            <boxGeometry args={[24.5, 0.05, 0.12]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.35} metalness={0.8} />
          </mesh>
        ))}

        {/* Terminal Divider Roadway between ACT and Ma'alla */}
        <mesh position={[1.2, 0.15, -9.5]}>
          <boxGeometry args={[2.1, 0.02, 26.2]} />
          <meshStandardMaterial color="#1e293b" roughness={0.9} metalness={0.05} />
        </mesh>

        {/* ACT Ship-to-Shore (STS) Gantry Cranes */}
        <StsGantryCrane position={[-20.5, 0.14, 1.0]} isSoftwareGl={isSoftwareGl} />
        <StsGantryCrane position={[-14.5, 0.14, 1.0]} isSoftwareGl={isSoftwareGl} />
        <StsGantryCrane position={[-8.5, 0.14, 1.0]} isSoftwareGl={isSoftwareGl} />
        <StsGantryCrane position={[-2.8, 0.14, 1.0]} isSoftwareGl={isSoftwareGl} />

        {/* ACT RTG Yard Cranes straddling Blocks A & D */}
        <RtgYardCrane position={[-14.2, 0.14, -2.5]} isSoftwareGl={isSoftwareGl} />
        <RtgYardCrane position={[-3.2, 0.14, -10.5]} isSoftwareGl={isSoftwareGl} />

        {/* Reefer Power Supply Gantry along Block C (RF-BLOCK-C2) */}
        <group position={[-16.5, 0.14, -13.5]}>
          <mesh position={[0, 0.9, 0]}>
            <boxGeometry args={[9.0, 0.18, 0.25]} />
            <meshStandardMaterial color="#0ea5e9" roughness={0.35} metalness={0.55} />
          </mesh>
          {[-4.2, -1.4, 1.4, 4.2].map((px) => (
            <mesh key={px} position={[px, 0.5, 0]}>
              <boxGeometry args={[0.16, 1.0, 0.18]} />
              <meshStandardMaterial color="#38bdf8" roughness={0.4} metalness={0.6} />
            </mesh>
          ))}
        </group>

        {/* Designated Container Yard Stacking Pads (Blocks A–F) with Procedural Stencils */}
        {blocks.map((block) => (
          <mesh
            key={block.code}
            rotation={[-Math.PI / 2, 0, 0]}
            position={[block.center[0], 0.155, block.center[1]]}
            receiveShadow={!isSoftwareGl}
          >
            <planeGeometry args={block.size} />
            <meshStandardMaterial
              map={textures.blockSignTextures[block.code]}
              roughness={0.85}
              metalness={0.05}
              polygonOffset
              polygonOffsetFactor={-1}
              polygonOffsetUnits={-1}
            />
          </mesh>
        ))}

        {/* ACT Terminal Architectural Signboard */}
        <group position={[-11.5, 0.14, -22.2]}>
          <mesh position={[-3.2, 1.5, 0]}>
            <cylinderGeometry args={[0.12, 0.12, 3.0, 8]} />
            <meshStandardMaterial color="#64748b" roughness={0.4} metalness={0.7} />
          </mesh>
          <mesh position={[3.2, 1.5, 0]}>
            <cylinderGeometry args={[0.12, 0.12, 3.0, 8]} />
            <meshStandardMaterial color="#64748b" roughness={0.4} metalness={0.7} />
          </mesh>
          <mesh position={[0, 2.6, 0]}>
            <boxGeometry args={[7.4, 1.75, 0.22]} />
            <meshStandardMaterial map={banners.act} roughness={0.4} metalness={0.2} />
          </mesh>
        </group>
      </group>

      {/* ======================== MA'ALLA COVERED TRANSIT SHED 3 (MW-SHED-03) ======================== */}
      <group position={[10.1, 0.14, -12.0]}>
        {/* Interior Concrete Warehouse Floor */}
        <mesh position={[0, 0.04, 0]} receiveShadow={!isSoftwareGl}>
          <boxGeometry args={[12.4, 0.08, 8.2]} />
          <meshStandardMaterial color="#475569" roughness={0.85} metalness={0.08} />
        </mesh>

        {/* Steel Portal Columns (10 Structural Bays) */}
        {[-5.9, -2.95, 0, 2.95, 5.9].map((cx) => (
          <group key={cx}>
            <mesh position={[cx, 1.45, -3.9]} castShadow={!isSoftwareGl}>
              <boxGeometry args={[0.24, 2.9, 0.24]} />
              <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.6} />
            </mesh>
            <mesh position={[cx, 1.45, 3.9]} castShadow={!isSoftwareGl}>
              <boxGeometry args={[0.24, 2.9, 0.24]} />
              <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.6} />
            </mesh>
          </group>
        ))}

        {/* Rear & Side Cladding Walls (Open Front Loading Bays for Inspection) */}
        <mesh position={[0, 1.45, -3.95]} castShadow={!isSoftwareGl}>
          <boxGeometry args={[12.1, 2.85, 0.16]} />
          <meshStandardMaterial color="#64748b" roughness={0.65} metalness={0.3} />
        </mesh>
        <mesh position={[-5.98, 1.45, 0]} castShadow={!isSoftwareGl}>
          <boxGeometry args={[0.16, 2.85, 7.9]} />
          <meshStandardMaterial color="#64748b" roughness={0.65} metalness={0.3} />
        </mesh>
        <mesh position={[5.98, 1.45, 0]} castShadow={!isSoftwareGl}>
          <boxGeometry args={[0.16, 2.85, 7.9]} />
          <meshStandardMaterial color="#64748b" roughness={0.65} metalness={0.3} />
        </mesh>

        {/* Pitched Roof Panels (Cutaway Transparent Mode allows clicking interior warehouse cargo) */}
        <mesh
          position={[0, 3.15, -1.98]}
          rotation={[0.16, 0, 0]}
          raycast={cutawayRoofs ? () => null : undefined}
        >
          <boxGeometry args={[12.5, 0.14, 4.3]} />
          <meshStandardMaterial
            color="#38bdf8"
            roughness={0.45}
            metalness={0.45}
            transparent={cutawayRoofs}
            opacity={cutawayRoofs ? 0.18 : 0.96}
            depthWrite={!cutawayRoofs}
          />
        </mesh>
        <mesh
          position={[0, 3.15, 1.98]}
          rotation={[-0.16, 0, 0]}
          raycast={cutawayRoofs ? () => null : undefined}
        >
          <boxGeometry args={[12.5, 0.14, 4.3]} />
          <meshStandardMaterial
            color="#38bdf8"
            roughness={0.45}
            metalness={0.45}
            transparent={cutawayRoofs}
            opacity={cutawayRoofs ? 0.18 : 0.96}
            depthWrite={!cutawayRoofs}
          />
        </mesh>

        {/* Ridge Beam */}
        <mesh position={[0, 3.52, 0]}>
          <boxGeometry args={[12.55, 0.18, 0.25]} />
          <meshStandardMaterial color="#c8ab6f" roughness={0.4} metalness={0.5} />
        </mesh>
      </group>

      {/* ======================== ADEN GRAIN SILO COMPLEX (MW-SILO-A) ======================== */}
      <group position={[22.9, 0.14, -9.8]}>
        <GrainSiloTower position={[-1.7, 0, -1.5]} isSoftwareGl={isSoftwareGl} />
        <GrainSiloTower position={[1.7, 0, -1.5]} isSoftwareGl={isSoftwareGl} />
        <GrainSiloTower position={[-1.7, 0, 1.8]} isSoftwareGl={isSoftwareGl} />
        <GrainSiloTower position={[1.7, 0, 1.8]} isSoftwareGl={isSoftwareGl} />

        {/* Overhead Pneumatic Conveyor Catwalk */}
        <mesh position={[0, 5.25, 0.15]}>
          <boxGeometry args={[4.4, 0.45, 4.2]} />
          <meshStandardMaterial color="#475569" roughness={0.5} metalness={0.6} />
        </mesh>
        <mesh position={[0, 3.8, 6.2]} rotation={[0.25, 0, 0]}>
          <boxGeometry args={[0.75, 0.65, 9.6]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.42} metalness={0.58} />
        </mesh>
      </group>

      {/* Ma'alla Terminal Signboard */}
      <group position={[15.0, 0.14, -22.2]}>
        <mesh position={[-3.0, 1.5, 0]}>
          <cylinderGeometry args={[0.12, 0.12, 3.0, 8]} />
          <meshStandardMaterial color="#64748b" roughness={0.4} metalness={0.7} />
        </mesh>
        <mesh position={[3.0, 1.5, 0]}>
          <cylinderGeometry args={[0.12, 0.12, 3.0, 8]} />
          <meshStandardMaterial color="#64748b" roughness={0.4} metalness={0.7} />
        </mesh>
        <mesh position={[0, 2.6, 0]}>
          <boxGeometry args={[7.0, 1.75, 0.22]} />
          <meshStandardMaterial map={banners.mw} roughness={0.4} metalness={0.2} />
        </mesh>
      </group>

      {/* ======================== ADEN OIL HARBOR (LITTLE ADEN WEST PENINSULA) ======================== */}
      <group position={[-35.5, 0, -5.0]}>
        {/* Oil Harbor Land Reclamation Apron */}
        <mesh position={[0, -0.22, -3.5]} receiveShadow={!isSoftwareGl}>
          <boxGeometry args={[14.5, 0.72, 16.5]} />
          <meshStandardMaterial
            map={textures.tarmacAlbedo}
            color={isDark ? '#3b485c' : '#7c8a9e'}
            roughness={0.86}
            metalness={0.1}
          />
        </mesh>

        {/* Extending Concrete Oil Tanker Jetty Pier */}
        <mesh position={[0, -0.14, 9.2]} receiveShadow={!isSoftwareGl}>
          <boxGeometry args={[3.4, 0.68, 10.2]} />
          <meshStandardMaterial color="#64748b" roughness={0.8} metalness={0.14} />
        </mesh>
        {/* Jetty T-Head Loading Platform */}
        <mesh position={[0, -0.12, 13.8]} receiveShadow={!isSoftwareGl}>
          <boxGeometry args={[9.4, 0.72, 2.8]} />
          <meshStandardMaterial color="#475569" roughness={0.75} metalness={0.18} />
        </mesh>

        {/* Red Pipeline Manifold Running from Tank Farm to Jetty Head */}
        <mesh position={[-0.4, 0.45, 5.2]}>
          <boxGeometry args={[0.35, 0.25, 17.5]} />
          <meshStandardMaterial color="#dc2626" roughness={0.4} metalness={0.5} />
        </mesh>
        <mesh position={[0.4, 0.45, 5.2]}>
          <boxGeometry args={[0.35, 0.25, 17.5]} />
          <meshStandardMaterial color="#f59e0b" roughness={0.4} metalness={0.5} />
        </mesh>

        {/* Containment Safety Bund Wall around Tank Farm */}
        <mesh position={[0, 0.42, -9.8]}>
          <boxGeometry args={[11.4, 0.6, 0.35]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.85} metalness={0.1} />
        </mesh>
        <mesh position={[0, 0.42, -1.6]}>
          <boxGeometry args={[11.4, 0.6, 0.35]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.85} metalness={0.1} />
        </mesh>
        <mesh position={[-5.55, 0.42, -5.7]}>
          <boxGeometry args={[0.35, 0.6, 8.4]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.85} metalness={0.1} />
        </mesh>
        <mesh position={[5.55, 0.42, -5.7]}>
          <boxGeometry args={[0.35, 0.6, 8.4]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.85} metalness={0.1} />
        </mesh>

        {/* 4 Refined Petroleum Storage Tanks */}
        <OilStorageTank position={[-2.7, 0.14, -7.6]} isSoftwareGl={isSoftwareGl} />
        <OilStorageTank position={[2.7, 0.14, -7.6]} isSoftwareGl={isSoftwareGl} />
        <OilStorageTank position={[-2.7, 0.14, -3.7]} isSoftwareGl={isSoftwareGl} />
        <OilStorageTank position={[2.7, 0.14, -3.7]} isSoftwareGl={isSoftwareGl} />

        {/* Oil Harbor Signboard */}
        <group position={[0, 0.14, -11.4]}>
          <mesh position={[-2.6, 1.4, 0]}>
            <cylinderGeometry args={[0.12, 0.12, 2.8, 8]} />
            <meshStandardMaterial color="#64748b" roughness={0.4} metalness={0.7} />
          </mesh>
          <mesh position={[2.6, 1.4, 0]}>
            <cylinderGeometry args={[0.12, 0.12, 2.8, 8]} />
            <meshStandardMaterial color="#64748b" roughness={0.4} metalness={0.7} />
          </mesh>
          <mesh position={[0, 2.4, 0]}>
            <boxGeometry args={[6.4, 1.6, 0.22]} />
            <meshStandardMaterial map={banners.oh} roughness={0.4} metalness={0.2} />
          </mesh>
        </group>
      </group>

      {/* High-Mast Yard Lighting Towers along Roadways */}
      {([-24.0, -11.0, 1.2, 16.5, -28.8] as number[]).map((lx, idx) => (
        <group key={idx} position={[lx, 0.14, -15.5]}>
          <mesh position={[0, 3.2, 0]}>
            <cylinderGeometry args={[0.08, 0.14, 6.4, 8]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.45} metalness={0.7} />
          </mesh>
          <mesh position={[0, 6.45, 0]}>
            <boxGeometry args={[0.85, 0.22, 0.45]} />
            <meshStandardMaterial color="#fef08a" emissive="#fde047" emissiveIntensity={isDark ? 1.1 : 0.25} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
