/**
 * Unit tests for types.ts utility functions
 */

import {
  generateId,
  createEmptyPhaseStorage,
  hasEnoughAnswers,
  getNextPhase,
  hasEnoughForPhase,
  isIkigaiReadyToSave,
  getIkigaiPhaseIndex,
  MIN_ANSWERS_PER_PHASE,
  IKIGAI_PHASE_ORDER,
  WHY_FINDER_TOTAL_EXCHANGES,
  INITIAL_SESSION_DATA,
  INITIAL_PHASE_COUNTS,
  PhaseAnswerCounts,
  IkigaiPhase,
  WhyProfile,
  PhaseStorageData,
} from '../../src/types';

describe('generateId', () => {
  it('should generate unique IDs', () => {
    const id1 = generateId('test');
    const id2 = generateId('test');
    expect(id1).not.toBe(id2);
  });

  it('should include the prefix', () => {
    const id = generateId('profile');
    expect(id.startsWith('profile_')).toBe(true);
  });

  it('should use default prefix when none provided', () => {
    const id = generateId();
    expect(id.startsWith('id_')).toBe(true);
  });
});

describe('createEmptyPhaseStorage', () => {
  it('should return empty phase storage', () => {
    const storage = createEmptyPhaseStorage();
    expect(storage.whyFinder).toBeNull();
    expect(storage.phase1).toBeNull();
    expect(storage.phase2).toBeNull();
    expect(storage.phase3).toBeNull();
    expect(storage.phase4).toBeNull();
    expect(storage.overlaps).toBeNull();
  });
});

describe('hasEnoughAnswers', () => {
  it('should return true when phase has enough answers', () => {
    const counts: PhaseAnswerCounts = {
      love: MIN_ANSWERS_PER_PHASE,
      goodAt: 0,
      worldNeeds: 0,
      paidFor: 0,
    };
    expect(hasEnoughAnswers(counts, 'phase1_love')).toBe(true);
  });

  it('should return false when phase has insufficient answers', () => {
    const counts: PhaseAnswerCounts = {
      love: MIN_ANSWERS_PER_PHASE - 1,
      goodAt: 0,
      worldNeeds: 0,
      paidFor: 0,
    };
    expect(hasEnoughAnswers(counts, 'phase1_love')).toBe(false);
  });

  it('should check correct counter for each phase', () => {
    const counts: PhaseAnswerCounts = {
      love: 0,
      goodAt: MIN_ANSWERS_PER_PHASE,
      worldNeeds: MIN_ANSWERS_PER_PHASE,
      paidFor: MIN_ANSWERS_PER_PHASE,
    };

    expect(hasEnoughAnswers(counts, 'phase1_love')).toBe(false);
    expect(hasEnoughAnswers(counts, 'phase2_good_at')).toBe(true);
    expect(hasEnoughAnswers(counts, 'phase3_world')).toBe(true);
    expect(hasEnoughAnswers(counts, 'phase4_paid')).toBe(true);
  });

  it('should return true for complete phase', () => {
    const counts = INITIAL_PHASE_COUNTS;
    expect(hasEnoughAnswers(counts, 'complete')).toBe(true);
  });
});

describe('getNextPhase', () => {
  it('should return next phase in sequence', () => {
    expect(getNextPhase('phase1_love')).toBe('phase2_good_at');
    expect(getNextPhase('phase2_good_at')).toBe('phase3_world');
    expect(getNextPhase('phase3_world')).toBe('phase4_paid');
    expect(getNextPhase('phase4_paid')).toBe('complete');
  });

  it('should return complete when already at complete', () => {
    expect(getNextPhase('complete')).toBe('complete');
  });
});

describe('getIkigaiPhaseIndex', () => {
  it('should return correct index for each phase', () => {
    expect(getIkigaiPhaseIndex('phase1_love')).toBe(0);
    expect(getIkigaiPhaseIndex('phase2_good_at')).toBe(1);
    expect(getIkigaiPhaseIndex('phase3_world')).toBe(2);
    expect(getIkigaiPhaseIndex('phase4_paid')).toBe(3);
    expect(getIkigaiPhaseIndex('complete')).toBe(4);
  });
});

describe('hasEnoughForPhase', () => {
  const createMockWhyProfile = (loveCount: number, goodAtCount: number): WhyProfile => ({
    id: 'test',
    name: 'Test Profile',
    createdAt: new Date().toISOString(),
    summary: 'Test summary',
    patterns: 'Test patterns',
    whyStatement: 'To test so that testing works',
    whyExplanation: 'Testing explanation',
    whatYouLove: Array(loveCount).fill('item'),
    whatYouAreGoodAt: Array(goodAtCount).fill('item'),
    modelUsed: 'test-model',
    exchangeCount: 12,
  });

  it('should return true when love phase has enough items', () => {
    const profile = createMockWhyProfile(MIN_ANSWERS_PER_PHASE, 0);
    expect(hasEnoughForPhase(profile, 'love')).toBe(true);
  });

  it('should return false when love phase has insufficient items', () => {
    const profile = createMockWhyProfile(MIN_ANSWERS_PER_PHASE - 1, 0);
    expect(hasEnoughForPhase(profile, 'love')).toBe(false);
  });

  it('should return true when goodAt phase has enough items', () => {
    const profile = createMockWhyProfile(0, MIN_ANSWERS_PER_PHASE);
    expect(hasEnoughForPhase(profile, 'goodAt')).toBe(true);
  });

  it('should return false when goodAt phase has insufficient items', () => {
    const profile = createMockWhyProfile(0, MIN_ANSWERS_PER_PHASE - 1);
    expect(hasEnoughForPhase(profile, 'goodAt')).toBe(false);
  });
});

describe('isIkigaiReadyToSave', () => {
  it('should return false for empty storage', () => {
    const storage = createEmptyPhaseStorage();
    expect(isIkigaiReadyToSave(storage)).toBe(false);
  });

  it('should return false when missing phases', () => {
    const storage: PhaseStorageData = {
      whyProfileId: 'test-id',
      whyFinder: null,
      phase1: { fullConversation: [], love: { bullets: [], quotes: [], summary: '' }, keyInsights: [], contextSummary: '', completedAt: '', exchangeCount: 0, autoFilled: false },
      phase2: null, // Missing
      phase3: null, // Missing
      phase4: null, // Missing
      overlaps: null,
    };
    expect(isIkigaiReadyToSave(storage)).toBe(false);
  });

  it('should return true when all phases are complete', () => {
    const mockPhaseData = {
      fullConversation: [],
      keyInsights: [],
      contextSummary: '',
      completedAt: new Date().toISOString(),
      exchangeCount: 3,
    };

    const storage: PhaseStorageData = {
      whyProfileId: 'test-id',
      whyFinder: null,
      phase1: { ...mockPhaseData, love: { bullets: [], quotes: [], summary: '' }, autoFilled: false },
      phase2: { ...mockPhaseData, goodAt: { bullets: [], quotes: [], summary: '' }, autoFilled: false },
      phase3: { ...mockPhaseData, worldNeeds: { bullets: [], quotes: [], summary: '', whoToHelp: [] } },
      phase4: { ...mockPhaseData, paidFor: { bullets: [], quotes: [], summary: '', currentPaths: [], potentialPaths: [], constraints: [] } },
      overlaps: {
        passion: { bullets: [], summary: '' },
        mission: { bullets: [], summary: '' },
        profession: { bullets: [], summary: '' },
        vocation: { bullets: [], summary: '' },
        computedAt: new Date().toISOString(),
      },
    };
    expect(isIkigaiReadyToSave(storage)).toBe(true);
  });
});

describe('Constants', () => {
  it('should have correct WHY_FINDER_TOTAL_EXCHANGES', () => {
    expect(WHY_FINDER_TOTAL_EXCHANGES).toBe(12);
  });

  it('should have correct MIN_ANSWERS_PER_PHASE', () => {
    expect(MIN_ANSWERS_PER_PHASE).toBe(3);
  });

  it('should have correct IKIGAI_PHASE_ORDER', () => {
    expect(IKIGAI_PHASE_ORDER).toEqual([
      'phase1_love',
      'phase2_good_at',
      'phase3_world',
      'phase4_paid',
      'complete',
    ]);
  });

  it('should have empty initial session data', () => {
    expect(INITIAL_SESSION_DATA.energizers).toHaveLength(0);
    expect(INITIAL_SESSION_DATA.drainers).toHaveLength(0);
    expect(INITIAL_SESSION_DATA.stories).toHaveLength(0);
    expect(INITIAL_SESSION_DATA.whyStatement).toBe('');
  });

  it('should have zero initial phase counts', () => {
    expect(INITIAL_PHASE_COUNTS.love).toBe(0);
    expect(INITIAL_PHASE_COUNTS.goodAt).toBe(0);
    expect(INITIAL_PHASE_COUNTS.worldNeeds).toBe(0);
    expect(INITIAL_PHASE_COUNTS.paidFor).toBe(0);
  });
});
