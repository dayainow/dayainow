import { STAGES_PER_CAPSULE } from '../league';
import { nextRecord } from '../rivalry';
import { SKINS, followupMedalChallenge, groveDebut, hasMedalPhoto, lastMedalChallenge, medalChallenge, medalMatch, nextPhotoMatch, skinMatch } from '../skins';
import { STAGES } from '../stages';

const cleared = (count: number) => Object.fromEntries(STAGES.slice(0, count).map(s => [s.id, 2]));

describe('six-skin photo', () => {
  const wins = Object.freeze({ dragon: 1, fox: 2, mech: 3, classic: 1, stellar: 2, grove: 6 });
  const saved = { campaign: cleared(6), shiny: { 1: true }, skinFirstWins: wins };

  it.each(SKINS)('offers the last missing skin %s without replacing other first wins', skin => {
    const progress = { ...saved, rivals: {}, skinFirstWins: Object.freeze({ ...wins, [skin]: undefined }) };
    const match = lastMedalChallenge(progress, STAGES_PER_CAPSULE);
    expect(match).toEqual({ skin, stage: STAGES[1] });
    expect(hasMedalPhoto({ ...progress, skinFirstWins: { ...progress.skinFirstWins, [skin]: match?.stage.id } })).toBe(true);
  });

  it('requires five valid medals, an unlocked final skin and a playable rematch', () => {
    const complete = { ...saved, rivals: {} };
    const five = { ...complete, skinFirstWins: { ...wins, grove: undefined } };
    expect(lastMedalChallenge(complete)).toBeNull();
    expect(lastMedalChallenge({ ...five, skinFirstWins: { ...five.skinFirstWins, fox: undefined } })).toBeNull();
    expect(lastMedalChallenge({ ...five, skinFirstWins: { ...five.skinFirstWins, fox: -1 } })).toBeNull();
    expect(lastMedalChallenge({ ...five, shiny: {} })).toBeNull();
    expect(lastMedalChallenge(five, 0)).toBeNull();
    expect(lastMedalChallenge(five, 1)).toEqual({ skin: 'grove', stage: STAGES[0] });
  });

  it('offers an unstarred first opponent, preferring a double reward, crown, then shiny', () => {
    const second = nextRecord(nextRecord(undefined, 'win', false), 'win', true);
    const progress = { ...saved, photoStars: SKINS.filter(skin => skin === 'dragon'), rivals: {} };
    expect(nextPhotoMatch(progress)).toEqual({ skin: 'fox', stage: STAGES[1] });
    expect(nextPhotoMatch({ ...progress, rivals: { 1: second } })?.skin).toBe('classic');
    expect(nextPhotoMatch({ ...progress, rivals: { 1: second, 3: second } })?.skin).toBe('mech');
    expect(nextPhotoMatch({ ...progress, photoStars: ['dragon', 'fox', 'mech'] })?.skin).toBe('stellar');
  });

  it('skips unavailable photo rematches and stops after the final star', () => {
    const progress = { ...saved, rivals: {}, photoStars: SKINS.filter(skin => skin !== 'grove') };
    expect(nextPhotoMatch(progress, STAGES_PER_CAPSULE)).toBeNull();
    expect(nextPhotoMatch(progress)).toEqual({ skin: 'grove', stage: STAGES[5] });
    expect(nextPhotoMatch({ ...progress, skinFirstWins: { ...wins, fox: 0 } })).toBeNull();
    expect(nextPhotoMatch({ ...progress, photoStars: [...SKINS] })).toBeNull();
  });

  it('opens from the old six medals even when the demo cannot replay one of the wins', () => {
    expect(hasMedalPhoto(saved)).toBe(true);
    expect(medalMatch(saved, 'grove', STAGES_PER_CAPSULE)).toBeNull();
    expect(medalMatch(saved, 'grove')?.stage.id).toBe(6);
    expect(hasMedalPhoto({ ...saved, skinFirstWins: { dragon: 1, fox: 1, mech: 1, classic: 1, stellar: 1, grove: 1 } })).toBe(true);
  });

  it('requires all six valid wins and a legitimately unlocked grove', () => {
    expect(hasMedalPhoto({ ...saved, skinFirstWins: {} })).toBe(false);
    expect(hasMedalPhoto({ ...saved, skinFirstWins: { ...wins, fox: undefined } })).toBe(false);
    expect(hasMedalPhoto({ ...saved, skinFirstWins: { ...wins, dragon: -1 } })).toBe(false);
    expect(hasMedalPhoto({ ...saved, campaign: cleared(5) })).toBe(false);
    expect(hasMedalPhoto({ ...saved, shiny: {} })).toBe(false);
  });
});

describe('first shiny sticker', () => {
  const before = { campaign: cleared(6), shiny: {}, skinFirstWins: { fox: 1 }, rivals: {} };
  const two = nextRecord(nextRecord(undefined, 'win', false), 'win', false);
  const after = { ...before, shiny: { 1: true }, rivals: { 6: two } };

  it('uses the wardrobe opponent within the edition without requiring another medal', () => {
    expect(groveDebut({ before, after }, 5)).toEqual({ skin: 'grove', stage: STAGES[1] });
    expect(groveDebut({ before, after }, 20)).toEqual({ skin: 'grove', stage: STAGES[5] });
    expect(groveDebut({ before, after }, 0)).toBeNull();
  });

  it('skips locked sets, repeat unlocks and a previously earned grove medal', () => {
    expect(groveDebut({ before, after: before })).toBeNull();
    expect(groveDebut({ before: after, after: { ...after, shiny: { 1: true, 2: true } } })).toBeNull();
    expect(groveDebut({ before, after: { ...after, skinFirstWins: { grove: 1 } } })).toBeNull();
  });
});

describe('medal challenge follow-ups', () => {
  const before = { campaign: cleared(6), shiny: {}, skinFirstWins: { mech: 1 }, rivals: {} };
  const after = { ...before, shiny: { 1: true }, skinFirstWins: { mech: 1, dragon: 1 } };

  it('offers the freshly unlocked grove, then the first missing set, without overwriting a medal', () => {
    expect(followupMedalChallenge({ before, after }, 'dragon')).toEqual({ skin: 'grove', stage: STAGES[1] });
    const grove = { ...after, shiny: { 1: true, 2: true }, skinFirstWins: { ...after.skinFirstWins, grove: 2 } };
    expect(followupMedalChallenge({ before: after, after: grove }, 'grove')).toEqual({ skin: 'fox', stage: STAGES[2] });
    expect(followupMedalChallenge({ before: after, after: grove }, 'dragon')).toBeNull();
    expect(followupMedalChallenge({ before, after }, 'fox')).toBeNull();
  });

  it('prefers a crown within the edition and stops when the photo is ready', () => {
    const two = nextRecord(nextRecord(undefined, 'win', false), 'win', true);
    const win = { before, after: { ...after, rivals: { 6: two } } };
    expect(followupMedalChallenge(win, 'dragon', 5)?.stage.id).toBe(2);
    expect(followupMedalChallenge(win, 'dragon', 20)?.stage.id).toBe(6);
    expect(followupMedalChallenge(win, 'dragon', 0)).toBeNull();
    const five = { ...after, skinFirstWins: { ...after.skinFirstWins, fox: 1, classic: 1, grove: 1 } };
    const six = { ...five, skinFirstWins: { ...five.skinFirstWins, stellar: 1 } };
    expect(followupMedalChallenge({ before: five, after: six }, 'stellar')).toBeNull();
  });
});

describe('medalChallenge', () => {
  const first = nextRecord(undefined, 'win', false);
  const second = nextRecord(first, 'win', true);
  const progress = { campaign: cleared(3), shiny: {}, skinFirstWins: { fox: 1 }, rivals: {} };

  it('only offers unlocked skins without a medal and never replaces a first win', () => {
    for (const skin of ['unknown', 'toString', undefined, ['dragon'], 'grove', 'fox']) {
      expect(medalChallenge(progress, skin)).toBeNull();
    }
    expect(medalChallenge(progress, 'dragon')).toEqual({ skin: 'dragon', stage: STAGES[0] });
    expect(medalChallenge({ ...progress, shiny: { 1: true } }, 'grove')).toEqual({ skin: 'grove', stage: STAGES[1] });
    expect(medalMatch(progress, 'fox')?.stage.id).toBe(1);
  });

  it('favors a double reward, then a crown, then a missing shiny, with a stable fallback', () => {
    const rivals = { 2: second, 3: second };
    const pick = (shiny: Record<string, boolean>) => medalChallenge({ ...progress, rivals, shiny }, 'mech')?.stage.id;
    expect(pick({ 2: true })).toBe(3);
    expect(pick({ 2: true, 3: true })).toBe(2);
    const crowned = nextRecord(second, 'win', false);
    const repeated = { ...second, wins: 5, crowned: true as const };
    const saved = { ...progress, rivals: { 2: crowned, 3: repeated }, shiny: { 2: true, 3: true } };
    expect(medalChallenge(saved, 'mech')?.stage.id).toBe(1);
    expect(medalChallenge({ ...saved, shiny: { 1: true, 2: true, 3: true } }, 'mech')?.stage.id).toBe(1);
  });

  it('never starts an uncleared stage or goes beyond the demo', () => {
    const limit = STAGES_PER_CAPSULE;
    const saved = { ...progress, campaign: { 1: 4, 2: 1.5, [limit + 1]: 1 }, rivals: { [limit + 1]: second } };
    expect(medalChallenge(saved, 'dragon', limit)).toBeNull();
    expect(medalChallenge(saved, 'dragon')?.stage.id).toBe(limit + 1);
    expect(medalChallenge({ ...progress, campaign: {} }, 'classic')).toBeNull();
  });
});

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
