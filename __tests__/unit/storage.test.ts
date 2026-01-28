import { getStorageStatus, canStore, safeSetItem } from '../../src/utils/storage';

describe('getStorageStatus', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns zero usage for empty storage', () => {
    const status = getStorageStatus();
    expect(status.usedBytes).toBe(0);
    expect(status.usagePercent).toBe(0);
  });

  it('returns a status object with expected fields', () => {
    const status = getStorageStatus();
    expect(status).toHaveProperty('usedBytes');
    expect(status).toHaveProperty('estimatedLimitBytes');
    expect(status).toHaveProperty('usagePercent');
    expect(status.estimatedLimitBytes).toBeGreaterThan(0);
  });
});

describe('canStore', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns true for small data', () => {
    expect(canStore(100)).toBe(true);
  });

  it('returns false for impossibly large data', () => {
    expect(canStore(100 * 1024 * 1024)).toBe(false);
  });
});

describe('safeSetItem', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns success for small data', () => {
    const result = safeSetItem('key', 'value');
    expect(result.success).toBe(true);
  });
});
