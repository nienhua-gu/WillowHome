import { useRef, useState } from 'react';
import { hotspots } from './plan';
import { defaultPlan } from './plan';
import Walk3D, { type Daylight, type DoorMode, type FlyCamera, type Player } from './Walk3D';

// Living-room starting position: standing near the dining table, looking toward the balcony windows.
const START_PLAYER: Player = { x: 2500, y: 9800, yaw: Math.PI, pitch: -0.15 };
const START_FLY: FlyCamera = { x: 0, y: 0, z: 2000, yaw: 0, pitch: -0.3 };

function todayDaylight(): Daylight {
  const now = new Date();
  return {
    date: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`,
    hour: 14,
  };
}

const DOOR_MODES: Record<string, DoorMode> = Object.fromEntries(
  defaultPlan.openings.filter(o => o.kind !== 'window').map(o => [o.id, 'open']),
) as Record<string, DoorMode>;

export default function Viewer() {
  const [player, setPlayer] = useState<Player>(START_PLAYER);
  const flyRef = useRef<FlyCamera>(START_FLY);
  const teleportSeq = useRef(0);

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#000' }}>
      <Walk3D
        plan={defaultPlan}
        eyeHeight={1600}
        player={player}
        onMove={setPlayer}
        flyCamera={flyRef.current}
        teleportSeq={teleportSeq.current}
        showFurniture
        highQuality
        lightsOn={false}
        fov={85}
        aoSamples={16}
        daylight={todayDaylight()}
        mode="room"
        doorModes={DOOR_MODES}
        onToggleDoor={() => {}}
        tileUrl="/floor-tile.webp"
        tileW={856}
        tileH={428}
        hotspots={hotspots}
      />
    </div>
  );
}
