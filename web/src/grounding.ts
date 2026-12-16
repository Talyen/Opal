// Coordinates in the trimmed sprite, left to right, measured up from its bottom.
// A contact can be a boot, a paw, or a piece of cloth resting on the floor.
type Contact = [name: string, x: number, rise: number, radius: number, opacity?: number];

export interface Footing {
  contacts: Contact[];
  castStrength?: number;
  softness?: number;
  spectral?: boolean;
  // A hovering creature can have no contacts and a constant floor clearance.
  hoverHeight?: number;
}

export const FOOTING: Record<string, Footing> = {
  'assets/sprites/hero_duelist.webp': { contacts: [['leftBoot', 149, 28, 47], ['rightBoot', 331, 0, 32]] },
  'assets/sprites/hero_bodyguard.webp': { contacts: [['leftBoot', 138, 0, 31], ['rightBoot', 370, 39, 51]] },
  'assets/sprites/hero_crimson.webp': { contacts: [['hem', 136, 2, 58, 0.6], ['leftBoot', 234, 1, 27], ['rightBoot', 405, 1, 41]] },
  'assets/sprites/enemy_aurochs.webp': { contacts: [['contact1', 100, 15, 41], ['contact2', 466, 54, 31], ['contact3', 556, 0, 38], ['contact4', 747, 42, 28]] },
  'assets/sprites/enemy_scarab.webp': { contacts: [['contact1', 51, 83, 27], ['contact2', 298, 1, 22], ['contact3', 616, 43, 27], ['contact4', 756, 117, 22]] },
  'assets/sprites/enemy_shade.webp': { contacts: [['contact1', 145, 21, 54], ['contact2', 410, 0, 36]], spectral: true, castStrength: 0.55, softness: 1.5 },
  'assets/sprites/enemy_fallen.webp': { contacts: [['contact1', 243, 26, 43], ['contact2', 402, 0, 25]] },
  'assets/sprites/enemy_veil_moth.webp': { contacts: [['contact1', 43, 24, 20], ['contact2', 139, 49, 20], ['contact3', 225, 0, 17], ['contact4', 423, 0, 20], ['contact5', 543, 43, 23]] },
  'assets/sprites/enemy_hollow_moon.webp': { contacts: [['contact1', 195, 25, 36], ['contact2', 405, 0, 25]], spectral: true, castStrength: 0.55, softness: 1.5 },
  'assets/sprites/enemy_revenant.webp': { contacts: [['contact1', 112, 21, 33], ['contact2', 293, 0, 22]] },
  'assets/sprites/enemy_coalhorn.webp': { contacts: [['contact1', 177, 30, 33], ['contact2', 473, 0, 27], ['contact3', 530, 61, 18], ['contact4', 752, 36, 21]] },
  'assets/sprites/enemy_boar.webp': { contacts: [['contact1', 308, 27, 29], ['contact2', 401, 0, 35], ['contact3', 529, 54, 23], ['contact4', 704, 37, 26]] },
  'assets/sprites/enemy_adder.webp': { contacts: [['contact1', 360, 24, 100], ['contact2', 604, 19, 106]], spectral: true, castStrength: 0.55, softness: 1.5 },
  'assets/sprites/enemy_witch.webp': { contacts: [['contact1', 236, 47, 33], ['contact2', 406, 66, 36]], spectral: true, castStrength: 0.55, softness: 1.5 },
  'assets/sprites/enemy_bowman.webp': { contacts: [['contact1', 138, 37, 36], ['contact2', 293, 0, 25]] },
  'assets/sprites/enemy_duelist.webp': { contacts: [['contact1', 289, 0, 43], ['contact2', 583, 44, 36]] },
  'assets/sprites/enemy_champion.webp': { contacts: [['contact1', 196, 34, 47], ['contact2', 424, 0, 29]] },
  'assets/sprites/enemy_wolf.webp': { contacts: [['contact1', 98, 27, 36], ['contact2', 270, 1, 33], ['contact3', 391, 55, 25], ['contact4', 598, 38, 27]] },
  'assets/sprites/enemy_hart.webp': { contacts: [['contact1', 199, 0, 24], ['contact2', 517, 27, 19], ['contact3', 725, 10, 19]] },
  'assets/sprites/enemy_reach.webp': { contacts: [['contact1', 106, 38, 56], ['contact2', 265, 1, 71], ['contact3', 480, 90, 58]], spectral: true, castStrength: 0.55, softness: 1.5 },
  'assets/sprites/enemy_witness.webp': { contacts: [['contact1', 102, 15, 66], ['contact2', 324, 29, 36], ['contact3', 554, 4, 33], ['contact4', 714, 0, 49]] },
  'assets/sprites/enemy_bearer.webp': { contacts: [['contact1', 152, 26, 44], ['contact2', 432, 0, 29]] },
  'assets/sprites/enemy_weaver.webp': { contacts: [['contact1', 39, 31, 19], ['contact2', 181, 60, 17], ['contact3', 272, 72, 14], ['contact4', 609, 1, 17], ['contact5', 759, 40, 17]] },
  'assets/sprites/enemy_palace_moth.webp': { contacts: [['contact1', 193, 23, 17], ['contact2', 342, 56, 17], ['contact3', 566, 0, 20]] },
  // Small pointed greaves support a much wider wing silhouette.
  'assets/sprites/enemy_seraph.webp': {
    contacts: [['leftToe', 415, 46, 24, 0.7], ['rightToe', 554, 0, 26]],
    castStrength: 0.82, softness: 1.25
  }
};

// Names are screen-relative. Rise measures the painted sole in the frame,
// lift is its distance above the floor. Global elevation moves only the body.
export interface FrameBounds {
  // Extents of a wider action frame in the original sprite coordinate system.
  left: number;
  bottom: number;
  width: number;
  height: number;
}

export interface Pose {
  bounds?: FrameBounds;
  elevation?: number;
  contacts?: Record<string, { x: number; rise: number; lift?: number }>;
}

export function contactPoints(footing: Footing, pose?: Pose) {
  return footing.contacts.map(([name, x, rise, radius, opacity = 1]) => {
    const point = pose?.contacts?.[name];
    const lift = (point?.lift ?? 0) + (pose?.elevation ?? 0) + (footing.hoverHeight ?? 0);
    const spread = 1 + lift / 45;
    return {
      x: point?.x ?? x,
      rise: (point?.rise ?? rise) - (point?.lift ?? 0),
      radius: radius * spread,
      opacity: Math.min(1, opacity / (spread * spread)),
      spread
    };
  });
}

export interface LandscapeLight {
  key: number;
  ambient: number;
  shade: number;
  // Offset of the far end of a shadow as fractions of standing height.
  dx: number;
  depth: number;
  softness: number;
  opacity: number;
}

// Cast displacement is independent of local sole shadows. A footless
// creature still projects its silhouette, even with no contact sprites.
export function castProfile(footing: Footing, light: LandscapeLight, height: number, pose?: Pose) {
  const elevation = (footing.hoverHeight ?? 0) + (pose?.elevation ?? 0);
  const spread = 1 + 5 * elevation / height;
  return {
    elevation,
    x: elevation * light.dx,
    y: elevation * light.depth,
    strength: (footing.castStrength ?? 1) * (footing.spectral ? 1 : 1.25) / spread,
    softness: (footing.softness ?? 1) * (footing.spectral ? 1 : 0.83) * spread
  };
}

// Pin the near edge of a two-row mesh to the painted soles. Only the far
// edge moves with the light. Shared vertices bridge the gaps between feet.
export function projectShadow(width: number, height: number, contacts: Contact[], light: LandscapeLight, pose?: Pose) {
  const bounds = pose?.bounds ?? { left: 0, bottom: 0, width, height };
  const columns: number[][] = [];
  for (const [name, x, rise, radius] of contacts) {
    const point = pose?.contacts?.[name];
    const center = point?.x ?? x;
    const y = point?.rise ?? rise;
    const floor = y - (point?.lift ?? 0);
    columns.push([center - radius, y, floor], [center + radius, y, floor]);
  }
  // Limbs may cross. Preserve left-to-right UV order during the crossing.
  columns.sort((a, b) => a[0] - b[0]);
  const first = columns[0] ?? [0, 0, 0];
  const last = columns.at(-1) ?? first;
  columns.unshift([bounds.left, first[1], first[2]]);
  columns.push([bounds.left + bounds.width, last[1], last[2]]);

  const positions = new Float32Array(columns.length * 4);
  const uvs = new Float32Array(positions.length);
  columns.forEach(([x, rise, floor], i) => {
    const far = 2 * i;
    const near = far + 2 * columns.length;
    positions[far] = x - width / 2 + height * light.dx;
    positions[far + 1] = height * light.depth;
    positions[near] = x - width / 2;
    positions[near + 1] = -floor;
    uvs[far] = uvs[near] = (x - bounds.left) / bounds.width;
    uvs[near + 1] = 1 - (rise + bounds.bottom) / bounds.height;
  });
  return { positions, uvs };
}
