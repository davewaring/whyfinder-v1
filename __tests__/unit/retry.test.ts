import { withRetry } from '../../src/utils/retry';

describe('withRetry', () => {
  it('returns result on first success', async () => {
    const result = await withRetry(() => Promise.resolve('ok'));
    expect(result).toBe('ok');
  });

  it('retries on failure and succeeds', async () => {
    let attempt = 0;
    const result = await withRetry(
      () => {
        attempt++;
        if (attempt < 2) throw new Error('fail');
        return Promise.resolve('recovered');
      },
      { maxAttempts: 3, baseDelayMs: 10 }
    );
    expect(result).toBe('recovered');
    expect(attempt).toBe(2);
  });

  it('throws after max attempts', async () => {
    await expect(
      withRetry(() => Promise.reject(new Error('always fails')), {
        maxAttempts: 2,
        baseDelayMs: 10,
      })
    ).rejects.toThrow('always fails');
  });

  it('does not retry AbortError', async () => {
    let attempt = 0;
    const abortError = new Error('aborted');
    abortError.name = 'AbortError';

    await expect(
      withRetry(
        () => {
          attempt++;
          throw abortError;
        },
        { maxAttempts: 3, baseDelayMs: 10 }
      )
    ).rejects.toThrow('aborted');

    expect(attempt).toBe(1);
  });

  it('uses exponential backoff', async () => {
    const timestamps: number[] = [];
    let attempt = 0;

    await withRetry(
      () => {
        timestamps.push(Date.now());
        attempt++;
        if (attempt < 3) throw new Error('fail');
        return Promise.resolve('ok');
      },
      { maxAttempts: 3, baseDelayMs: 50, maxDelayMs: 5000 }
    );

    // Second retry should wait longer than first
    const delay1 = timestamps[1] - timestamps[0];
    const delay2 = timestamps[2] - timestamps[1];
    expect(delay2).toBeGreaterThanOrEqual(delay1);
  });
});
