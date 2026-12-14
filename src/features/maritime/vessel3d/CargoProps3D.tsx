import type { CargoInteriorPropType } from './vessel3DLogic';

interface CargoProps3DProps {
  propType: CargoInteriorPropType;
  /** Container interior [lengthX, heightY, widthZ] */
  dimensions: [number, number, number];
}

/**
 * Multi-part stylized 3D cargo assemblies rendered inside an opened container.
 * Every prop sits flush on the container floor (y = -height/2 + 0.04).
 */
export function CargoProps3D({ propType, dimensions }: CargoProps3DProps) {
  const [len, h, wid] = dimensions;
  const floorY = -h / 2 + 0.04;
  const innerLen = len - 0.14;
  const innerWid = wid - 0.12;

  if (propType === 'barrels') {
    // 2 rows x 4 columns of ribbed chemical/hazmat 55-gallon drums on containment pallets
    const cols = len > 1.7 ? 4 : 3;
    const rows = 2;
    const drumRadius = Math.min(innerWid / 4.8, innerLen / (cols * 2.5));
    const drumHeight = h * 0.58;
    const drums: Array<[number, number]> = [];
    for (let c = 0; c < cols; c++) {
      const x = -innerLen * 0.36 + (cols > 1 ? (c / (cols - 1)) * (innerLen * 0.72) : 0);
      for (let r = 0; r < rows; r++) {
        const z = r === 0 ? -innerWid * 0.23 : innerWid * 0.23;
        drums.push([x, z]);
      }
    }

    return (
      <group>
        {/* Yellow spill containment pallet base */}
        <mesh position={[0, floorY + 0.03, 0]}>
          <boxGeometry args={[innerLen * 0.92, 0.06, innerWid * 0.88]} />
          <meshStandardMaterial color="#eab308" roughness={0.65} metalness={0.1} />
        </mesh>
        {drums.map(([x, z], idx) => (
          <group key={idx} position={[x, floorY + 0.06 + drumHeight / 2, z]}>
            {/* Main drum body */}
            <mesh>
              <cylinderGeometry args={[drumRadius, drumRadius, drumHeight, 16]} />
              <meshStandardMaterial
                color={idx % 2 === 0 ? '#dc2626' : '#b91c1c'}
                roughness={0.35}
                metalness={0.55}
              />
            </mesh>
            {/* Upper & lower rolling hoops */}
            <mesh position={[0, drumHeight * 0.24, 0]}>
              <cylinderGeometry args={[drumRadius * 1.05, drumRadius * 1.05, 0.03, 16]} />
              <meshStandardMaterial color="#facc15" roughness={0.45} metalness={0.3} />
            </mesh>
            <mesh position={[0, -drumHeight * 0.24, 0]}>
              <cylinderGeometry args={[drumRadius * 1.05, drumRadius * 1.05, 0.03, 16]} />
              <meshStandardMaterial color="#facc15" roughness={0.45} metalness={0.3} />
            </mesh>
            {/* Top bung cap */}
            <mesh position={[drumRadius * 0.4, drumHeight / 2 + 0.015, 0]}>
              <cylinderGeometry args={[drumRadius * 0.16, drumRadius * 0.16, 0.03, 10]} />
              <meshStandardMaterial color="#e2e8f0" roughness={0.25} metalness={0.85} />
            </mesh>
          </group>
        ))}
      </group>
    );
  }

  if (propType === 'pallets') {
    // Refrigerated / cold-chain Euro-pallets with chilled thermal cartons & blue strapping
    const palletCount = len > 1.7 ? 3 : 2;
    const palletLen = (innerLen * 0.88) / palletCount - 0.06;
    const palletWid = innerWid * 0.82;
    const stackH = h * 0.56;

    return (
      <group>
        {Array.from({ length: palletCount }).map((_, idx) => {
          const x = -innerLen * 0.34 + (idx / (palletCount - 1)) * (innerLen * 0.68);
          return (
            <group key={idx} position={[x, floorY, 0]}>
              {/* Timber pallet runners & deck */}
              <mesh position={[0, 0.03, 0]}>
                <boxGeometry args={[palletLen, 0.06, palletWid]} />
                <meshStandardMaterial color="#b4834b" roughness={0.88} metalness={0.02} />
              </mesh>
              {/* Chilled insulated boxes (2x2 stack) */}
              <mesh position={[-palletLen * 0.22, 0.06 + stackH * 0.26, -palletWid * 0.22]}>
                <boxGeometry args={[palletLen * 0.44, stackH * 0.5, palletWid * 0.44]} />
                <meshStandardMaterial color="#e0f2fe" roughness={0.42} metalness={0.05} />
              </mesh>
              <mesh position={[palletLen * 0.22, 0.06 + stackH * 0.26, -palletWid * 0.22]}>
                <boxGeometry args={[palletLen * 0.44, stackH * 0.5, palletWid * 0.44]} />
                <meshStandardMaterial color="#bae6fd" roughness={0.42} metalness={0.05} />
              </mesh>
              <mesh position={[-palletLen * 0.22, 0.06 + stackH * 0.26, palletWid * 0.22]}>
                <boxGeometry args={[palletLen * 0.44, stackH * 0.5, palletWid * 0.44]} />
                <meshStandardMaterial color="#bae6fd" roughness={0.42} metalness={0.05} />
              </mesh>
              <mesh position={[palletLen * 0.22, 0.06 + stackH * 0.26, palletWid * 0.22]}>
                <boxGeometry args={[palletLen * 0.44, stackH * 0.5, palletWid * 0.44]} />
                <meshStandardMaterial color="#e0f2fe" roughness={0.42} metalness={0.05} />
              </mesh>
              {/* Upper tier thermal box */}
              <mesh position={[0, 0.06 + stackH * 0.72, 0]}>
                <boxGeometry args={[palletLen * 0.86, stackH * 0.42, palletWid * 0.82]} />
                <meshStandardMaterial color="#38bdf8" roughness={0.35} metalness={0.12} />
              </mesh>
              {/* Cargo strapping band */}
              <mesh position={[0, 0.06 + stackH * 0.48, 0]}>
                <boxGeometry args={[palletLen * 0.9, 0.025, palletWid * 0.88]} />
                <meshStandardMaterial color="#1d4ed8" roughness={0.5} metalness={0.2} />
              </mesh>
            </group>
          );
        })}
      </group>
    );
  }

  if (propType === 'vehicles') {
    // Stylized commercial light-duty vehicle secured on wheel chocks inside container
    const bodyLen = innerLen * 0.78;
    const bodyWid = innerWid * 0.72;
    const wheelR = h * 0.14;
    const axleY = floorY + wheelR;

    return (
      <group>
        {/* Steel tie-down ramp rails */}
        <mesh position={[0, floorY + 0.015, -bodyWid * 0.42]}>
          <boxGeometry args={[innerLen * 0.88, 0.03, 0.08]} />
          <meshStandardMaterial color="#475569" roughness={0.55} metalness={0.65} />
        </mesh>
        <mesh position={[0, floorY + 0.015, bodyWid * 0.42]}>
          <boxGeometry args={[innerLen * 0.88, 0.03, 0.08]} />
          <meshStandardMaterial color="#475569" roughness={0.55} metalness={0.65} />
        </mesh>

        {/* Lower chassis & cargo bed */}
        <mesh position={[0, axleY + h * 0.14, 0]}>
          <boxGeometry args={[bodyLen, h * 0.22, bodyWid]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.28} metalness={0.55} />
        </mesh>
        {/* Cab roof & pillars */}
        <mesh position={[bodyLen * 0.16, axleY + h * 0.34, 0]}>
          <boxGeometry args={[bodyLen * 0.42, h * 0.22, bodyWid * 0.9]} />
          <meshStandardMaterial color="#0f766e" roughness={0.3} metalness={0.45} />
        </mesh>
        {/* Tinted windshield */}
        <mesh position={[bodyLen * 0.37, axleY + h * 0.34, 0]}>
          <boxGeometry args={[0.03, h * 0.17, bodyWid * 0.82]} />
          <meshStandardMaterial color="#0b1322" roughness={0.12} metalness={0.85} />
        </mesh>
        {/* Headlights */}
        <mesh position={[bodyLen * 0.505, axleY + h * 0.15, -bodyWid * 0.32]}>
          <boxGeometry args={[0.025, 0.055, 0.08]} />
          <meshStandardMaterial color="#fef08a" emissive="#fef08a" emissiveIntensity={0.6} />
        </mesh>
        <mesh position={[bodyLen * 0.505, axleY + h * 0.15, bodyWid * 0.32]}>
          <boxGeometry args={[0.025, 0.055, 0.08]} />
          <meshStandardMaterial color="#fef08a" emissive="#fef08a" emissiveIntensity={0.6} />
        </mesh>
        {/* 4 Wheels */}
        {[
          [-bodyLen * 0.3, -bodyWid * 0.48],
          [-bodyLen * 0.3, bodyWid * 0.48],
          [bodyLen * 0.3, -bodyWid * 0.48],
          [bodyLen * 0.3, bodyWid * 0.48],
        ].map(([wx, wz], idx) => (
          <mesh key={idx} position={[wx, axleY, wz]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[wheelR, wheelR, 0.07, 16]} />
            <meshStandardMaterial color="#1e293b" roughness={0.85} metalness={0.15} />
          </mesh>
        ))}
      </group>
    );
  }

  if (propType === 'machinery_crates') {
    // Electronics / Industrial machinery skids & precision server/generator cabinets
    const unitCount = len > 1.7 ? 2 : 1;
    const unitLen = (innerLen * 0.84) / unitCount - 0.08;
    const unitH = h * 0.58;
    const unitWid = innerWid * 0.78;

    return (
      <group>
        {Array.from({ length: unitCount }).map((_, idx) => {
          const x =
            unitCount === 1
              ? 0
              : idx === 0
                ? -innerLen * 0.24
                : innerLen * 0.24;
          return (
            <group key={idx} position={[x, floorY, 0]}>
              {/* Heavy steel skid base */}
              <mesh position={[0, 0.04, 0]}>
                <boxGeometry args={[unitLen, 0.08, unitWid]} />
                <meshStandardMaterial color="#334155" roughness={0.45} metalness={0.75} />
              </mesh>
              {/* Precision emerald/slate machinery housing */}
              <mesh position={[0, 0.08 + unitH * 0.46, 0]}>
                <boxGeometry args={[unitLen * 0.9, unitH * 0.86, unitWid * 0.88]} />
                <meshStandardMaterial color="#10b981" roughness={0.32} metalness={0.58} />
              </mesh>
              {/* Metallic control panel & louver accent */}
              <mesh position={[0, 0.08 + unitH * 0.46, unitWid * 0.45]}>
                <boxGeometry args={[unitLen * 0.65, unitH * 0.56, 0.03]} />
                <meshStandardMaterial color="#0f172a" roughness={0.25} metalness={0.8} />
              </mesh>
              {/* Top lifting eye-bolts / cooling shroud */}
              <mesh position={[0, 0.08 + unitH * 0.94, 0]}>
                <boxGeometry args={[unitLen * 0.52, 0.06, unitWid * 0.52]} />
                <meshStandardMaterial color="#c8ab6f" roughness={0.28} metalness={0.82} />
              </mesh>
            </group>
          );
        })}
      </group>
    );
  }

  // Default: 'timber_crates' — General & construction reinforced wooden crates + steel bundles
  const crateCount = len > 1.7 ? 3 : 2;
  const crateLen = (innerLen * 0.86) / crateCount - 0.05;
  const crateH = h * 0.56;
  const crateWid = innerWid * 0.8;

  return (
    <group>
      {Array.from({ length: crateCount }).map((_, idx) => {
        const x = -innerLen * 0.32 + (idx / (crateCount - 1)) * (innerLen * 0.64);
        return (
          <group key={idx} position={[x, floorY, 0]}>
            {/* Main crate body */}
            <mesh position={[0, crateH / 2, 0]}>
              <boxGeometry args={[crateLen, crateH, crateWid]} />
              <meshStandardMaterial color="#c28b4e" roughness={0.86} metalness={0.04} />
            </mesh>
            {/* Outer timber framing ribs */}
            <mesh position={[0, 0.035, 0]}>
              <boxGeometry args={[crateLen + 0.025, 0.05, crateWid + 0.025]} />
              <meshStandardMaterial color="#925e2c" roughness={0.9} metalness={0.02} />
            </mesh>
            <mesh position={[0, crateH - 0.035, 0]}>
              <boxGeometry args={[crateLen + 0.025, 0.05, crateWid + 0.025]} />
              <meshStandardMaterial color="#925e2c" roughness={0.9} metalness={0.02} />
            </mesh>
            {/* Metallic corner straps */}
            <mesh position={[0, crateH * 0.5, 0]}>
              <boxGeometry args={[crateLen + 0.03, 0.035, crateWid + 0.03]} />
              <meshStandardMaterial color="#475569" roughness={0.4} metalness={0.78} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
