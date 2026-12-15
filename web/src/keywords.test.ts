import { describe, expect, it } from 'vitest';
import { KEYWORDS, extractKeywordIds, highlightKeywords } from './keywords';
import {
  addCrowdControl, ccThreshold, decayBlock, dodgeChance, emptyStacks, forgeBonus, leechHeal,
  remainingDotDamage, resolveHit, tickBleed, tickBurn, tickPoison, triggerThorns, wishOffer
} from './keywordRules';

describe('keyword registry', () => {
  it('has Alchemy’s keywords except Mana, plus Sanity and Torchlight', () => {
    expect(Object.keys(KEYWORDS)).toHaveLength(22);
    expect(extractKeywordIds('Mana')).toEqual([]);
    expect(KEYWORDS.sanity.label).toBe('Sanity');
    expect(KEYWORDS.torchlight.label).toBe('Torchlight');
  });

  it('recognizes every label and inflections, in first-occurrence order, without fragments', () => {
    for (const def of Object.values(KEYWORDS)) expect(extractKeywordIds(def.label)).toEqual([def.id]);
    expect(extractKeywordIds('Frozen, Burning; Leeching. Block')).toEqual(['freeze', 'burn', 'leech', 'block']);
    expect(extractKeywordIds('dodgeball blocker unconsumed')).toEqual([]);
  });

  it('no longer treats removed Opalescent words as keywords', () => {
    expect(extractKeywordIds('Strike a Foe. Guard an Ally. Marked. Crit. Execute. Ward. Lifesteal. Composure.')).toEqual([]);
  });

  it('highlights keywords with their color and keeps the original word', () => {
    const html = highlightKeywords('Gain 12 Block.');
    expect(html).toContain('class="kw kw-block"');
    expect(html).toContain(`--kw:${KEYWORDS.block.color}`);
    expect(html).toContain('>Block</strong>');
    expect(highlightKeywords('Gold')).toContain('kw-pill');
  });
});

describe('keyword rule stubs', () => {
  it('ticks damage over time', () => {
    expect(tickBurn(9)).toEqual({ damage: 9, remaining: 4 });
    expect(tickPoison(10)).toEqual({ damage: 10, remaining: 8 });
    expect(tickPoison(3)).toEqual({ damage: 3, remaining: 2 });
    expect(tickPoison(0)).toEqual({ damage: 0, remaining: 0 });
    expect(tickBleed(6)).toEqual({ damage: 6, remaining: 0 });
  });

  it('detonates every remaining tick at once', () => {
    expect(remainingDotDamage('bleed', 4)).toBe(4);
    expect(remainingDotDamage('burn', 4)).toBe(7);
    expect(remainingDotDamage('poison', 4)).toBe(10);
    expect(remainingDotDamage('poison', 0)).toBe(0);
  });

  it('halves Block and caps hero Dodge', () => {
    expect(decayBlock(9)).toBe(4);
    expect(dodgeChance(0, false, false)).toBeCloseTo(0.05);
    expect(dodgeChance(2, true, false)).toBe(0.75);
    expect(dodgeChance(0.2, true, true)).toBe(0);
  });

  it('applies Block, then Armor only to Physical and Stun, and decays Armor on Health damage', () => {
    expect(resolveHit(10, 'physical', 4, 3)).toEqual({ healthDamage: 3, blockLeft: 0, armorLeft: 2 });
    expect(resolveHit(10, 'holy', 4, 3)).toEqual({ healthDamage: 6, blockLeft: 0, armorLeft: 2 });
    expect(resolveHit(5, 'stun', 10, 3)).toEqual({ healthDamage: 0, blockLeft: 5, armorLeft: 3 });
    expect(forgeBonus('physical', 2)).toBe(2);
    expect(forgeBonus('burn', 2)).toBe(0);
  });

  it('spends all Thorns and Leeches half', () => {
    expect(triggerThorns(4)).toEqual({ natureDamage: 4, remaining: 0 });
    expect(leechHeal(7)).toBe(4);
    expect(leechHeal(3)).toBe(2);
    expect(leechHeal(2)).toBe(1);
  });

  it('builds Freeze/Stun to a skipped turn, then grants shared immunity', () => {
    const threshold = ccThreshold(false, 200, 60);
    expect(threshold).toBe(30);
    expect(ccThreshold(true, 120, 10)).toBe(60);
    const first = addCrowdControl(emptyStacks(), 'freeze', 20, threshold);
    expect(first).toMatchObject({ triggered: false, stacks: { freezeBuildup: 20 } });
    const second = addCrowdControl(first.stacks, 'freeze', 10, threshold);
    expect(second).toMatchObject({ triggered: true, stacks: { freezeBuildup: 0, skipTurns: 1, ccImmunityTurns: 3 } });
    expect(addCrowdControl({ ...second.stacks, skipTurns: 0 }, 'stun', 99, threshold).triggered).toBe(false);
  });

  it('offers distinct Wish choices', () => {
    let i = 0;
    const rng = () => [0, 0.99, 0][i++]!;
    expect(wishOffer(['a', 'b', 'c', 'd'], rng)).toEqual(['a', 'd', 'b']);
  });
});
