import { describe, expect, it } from 'vitest';
import { LANDSCAPE_LIGHTS, makeBossEncounter, makeEncounter, makeStartingParty } from './content';
import { castProfile, contactPoints, FOOTING, projectShadow } from './grounding';

describe('ground contact', () => {
  it('covers each grounded combatant with ordered, distinct contacts', () => {
    const encounters = (['vigil', 'hunt', 'procession'] as const).flatMap((id) => makeEncounter(id));
    for (const unit of [...makeStartingParty(), ...encounters, ...makeBossEncounter()]) {
      expect(FOOTING, unit.id).toHaveProperty([unit.spritePath]);
      const { contacts, hoverHeight } = FOOTING[unit.spritePath];
      if (hoverHeight && !contacts.length) continue;
      expect(contacts.length, unit.id).toBeGreaterThan(0);
      expect(new Set(contacts.map(([name]) => name)).size).toBe(contacts.length);
      let end = 0;
      for (const [, x, rise, radius] of contacts) {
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

  it('tracks a moving sole while keeping the shadow on the ground', () => {
    const footing = FOOTING['assets/sprites/hero_duelist.webp'];
    const light = LANDSCAPE_LIGHTS['assets/bg/bg_ash_toll.webp'];
    const pose = { contacts: { leftBoot: { x: 160, rise: 46, lift: 18 } } };
    const [left, right] = contactPoints(footing, pose);
    expect(left).toMatchObject({ x: 160, rise: 28 });
    expect(left.opacity).toBeLessThan(1);
    expect(left.radius).toBeGreaterThan(47);
    expect(right).toEqual(contactPoints(footing)[1]);
    const { positions, uvs } = projectShadow(406, 774, footing.contacts, light, pose);
    const start = positions.length / 2 + 2;
    expect(positions[start]).toBe(160 - 47 - 203);
    expect(positions[start + 1]).toBe(-28);
    expect(uvs[start + 1]).toBeCloseTo(1 - 46 / 774);
  });

  it('softens contacts during elevation without raising the ground', () => {
    const footing = FOOTING['assets/sprites/hero_duelist.webp'];
    const light = LANDSCAPE_LIGHTS['assets/bg/bg_last_orchard.webp'];
    const pose = { elevation: 45 };
    const [left] = contactPoints(footing, pose);
    expect(left.opacity).toBeCloseTo(0.25);
    expect(left.rise).toBe(28);
    expect(projectShadow(406, 774, footing.contacts, light, pose).positions)
      .toEqual(projectShadow(406, 774, footing.contacts, light).positions);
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

  it('projects a softer detached silhouette for an airborne creature with no feet', () => {
    const light = LANDSCAPE_LIGHTS['assets/bg/bg_last_orchard.webp'];
    const floating = { contacts: [], hoverHeight: 90 };
    const air = castProfile(floating, light, 500);
    const floor = castProfile({ contacts: [] }, light, 500);
    expect(air.strength).toBeLessThan(floor.strength);
    expect(air.softness).toBeGreaterThan(floor.softness);
    expect(air.x).toBeCloseTo(light.dx * 90);
    expect(air.y).toBeCloseTo(light.depth * 90);
    expect(contactPoints(floating)).toEqual([]);
    expect([...projectShadow(300, 500, [], light).uvs]).toEqual([0, 0, 1, 0, 0, 1, 1, 1]);
  });
});
