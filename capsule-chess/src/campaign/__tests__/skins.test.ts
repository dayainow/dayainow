import { STAGES_PER_CAPSULE } from '../league';
import { medalMatch, skinMatch } from '../skins';
import { STAGES } from '../stages';

const cleared = (count: number) => Object.fromEntries(STAGES.slice(0, count).map(s => [s.id, 2]));

describe('medalMatch', () => {
  it('keeps each medal tied to its first win even after a shiny rematch', () => {
    const progress = {
      campaign: Object.freeze({ 1: 1, 2: 3 }),
      shiny: Object.freeze({ 2: true }),
      skinFirstWins: Object.freeze({ fox: 2, grove: 1 }),
    };
    expect(medalMatch(progress, 'fox')).toEqual({ skin: 'fox', stage: STAGES[1] });
    expect(medalMatch(progress, 'grove')).toEqual({ skin: 'grove', stage: STAGES[0] });
  });

  it('rejects unknown, locked and unearned skins without using the classic medal', () => {
    const progress = { campaign: { 1: 2 }, shiny: {}, skinFirstWins: { classic: 1, grove: 1 } };
    for (const skin of ['unknown', 'toString', ['classic'], undefined, 'grove', 'dragon']) {
      expect(medalMatch(progress, skin)).toBeNull();
    }
    expect(medalMatch(progress, 'classic')).toEqual({ skin: 'classic', stage: STAGES[0] });
  });

  it('honors the demo boundary without substituting a different rival', () => {
    const limit = STAGES_PER_CAPSULE;
    const progress = { campaign: cleared(limit + 1), shiny: {}, skinFirstWins: { mech: limit, fox: limit + 1 } };
    expect(medalMatch(progress, 'mech', limit)?.stage.id).toBe(limit);
    expect(medalMatch(progress, 'fox', limit)).toBeNull();
    expect(medalMatch(progress, 'fox')?.stage.id).toBe(limit + 1);
    expect(medalMatch(progress, 'mech', 0)).toBeNull();
  });

  it('requires a real stage and a valid clear score', () => {
    for (const id of [0, 1.5, STAGES.length + 1]) {
      expect(medalMatch({ campaign: { [id]: 3 }, shiny: {}, skinFirstWins: { fox: id } }, 'fox')).toBeNull();
    }
    expect(medalMatch({ campaign: {}, shiny: {}, skinFirstWins: { fox: 1 } }, 'fox')).toBeNull();
    for (const stars of [0, 1.5, 4]) {
      expect(medalMatch({ campaign: { 1: stars }, shiny: {}, skinFirstWins: { fox: 1 } }, 'fox')).toBeNull();
    }
  });
});

describe('skinMatch', () => {
  it('starts at the first available opponent, including gaps in earlier saves', () => {
    expect(skinMatch({ campaign: {}, shiny: {} })).toEqual({ stage: STAGES[0], shuffle: false });
    expect(skinMatch({ campaign: { 1: 2, 3: 3 }, shiny: { 1: true } })).toEqual({ stage: STAGES[1], shuffle: false });
  });

  it('continues into the next capsule only when it is playable', () => {
    const progress = { campaign: cleared(STAGES_PER_CAPSULE), shiny: { 1: true, 3: true } };
    expect(skinMatch(progress)).toEqual({ stage: STAGES[STAGES_PER_CAPSULE], shuffle: false });
    expect(skinMatch(progress, STAGES_PER_CAPSULE)).toEqual({ stage: STAGES[1], shuffle: true });
    expect(skinMatch(progress, 0)).toBeNull();
  });

  it('seeks missing shiny stickers without changing stars or stickers', () => {
    const campaign = Object.freeze(cleared(STAGES.length));
    const shiny = Object.freeze({ 1: true, 2: true, 4: true });
    expect(skinMatch({ campaign, shiny })).toEqual({ stage: STAGES[2], shuffle: true });
  });

  it('offers a different opponent when the medal already opens the first shuffle choice', () => {
    const campaign = cleared(STAGES_PER_CAPSULE);
    const shiny = { 1: true, 3: true };
    expect(skinMatch({ campaign, shiny }, STAGES_PER_CAPSULE, 2)?.stage.id).toBe(4);
    const complete = Object.fromEntries(STAGES.map(s => [s.id, true]));
    expect(skinMatch({ campaign, shiny: complete }, STAGES_PER_CAPSULE, 5)?.stage.id).toBe(4);
    expect(skinMatch({ campaign, shiny }, undefined, 2)).toEqual({ stage: STAGES[5], shuffle: false });
  });

  it.each([STAGES_PER_CAPSULE, STAGES.length])('returns to the last playable master when all %i stickers shine', limit => {
    const campaign = cleared(STAGES.length);
    const shiny = Object.fromEntries(STAGES.map(s => [s.id, true]));
    expect(skinMatch({ campaign, shiny }, limit)).toEqual({ stage: STAGES[limit - 1], shuffle: true });
  });
});
