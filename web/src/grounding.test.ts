import { describe, expect, it } from 'vitest';
import { LANDSCAPE_LIGHTS, makeBossEncounter, makeNode1Enemies, makeStartingParty } from './content';
import { FOOTING, projectShadow } from './grounding';

describe('ground contact', () => {
  it('covers every combatant with ordered, distinct contacts', () => {
    for (const unit of [...makeStartingParty(), ...makeNode1Enemies(), ...makeBossEncounter()]) {
      const { contacts } = FOOTING[unit.spritePath];
      expect(contacts.length, unit.id).toBeGreaterThan(0);
      let end = 0;
      for (const [x, rise, radius] of contacts) {
        expect(x - radius).toBeGreaterThan(end);
        expect(radius).toBeGreaterThan(0);
        expect(rise).toBeGreaterThanOrEqual(0);
        end = x + radius;
      }
    }
  });

  it('keeps both Bodyguard soles pinned when the light changes sides', () => {
    const { contacts } = FOOTING['assets/sprites/hero_bodyguard.webp'];
    for (const light of Object.values(LANDSCAPE_LIGHTS)) {
      const { positions, uvs } = projectShadow(462, 774, contacts, light);
      const near = positions.length / 2;
      expect(positions[0]).toBeCloseTo(-231 + light.dx * 774);
      expect(positions[1]).toBeCloseTo(light.depth * 774);
      expect(positions[near + 3]).toBeCloseTo(0);
      expect(positions[near + 7]).toBe(-39);
      expect(uvs[near + 7]).toBeCloseTo(735 / 774);
    }
  });

  it('keeps the mesh from folding between the Stalker’s staggered paws', () => {
    const { contacts } = FOOTING['assets/sprites/enemy_stalker.webp'];
    for (const light of Object.values(LANDSCAPE_LIGHTS)) {
      const { positions: p } = projectShadow(782, 645, contacts, light);
      const near = p.length / 2;
      for (let i = 2; i < near; i += 2) {
        const j = near + i;
        // Signed area of the triangle joining two neighboring ground points to the far row.
        const area = (p[j] - p[j - 2]) * (p[i + 1] - p[j + 1]) - (p[j + 1] - p[j - 1]) * (p[i] - p[j]);
        expect(area).toBeGreaterThan(0);
      }
    }
  });
});
