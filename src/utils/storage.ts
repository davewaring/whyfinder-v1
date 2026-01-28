/**
 * Storage quota checking utilities
 */

export interface StorageStatus {
  usedBytes: number;
  estimatedLimitBytes: number;
  usagePercent: number;
}

export function getStorageStatus(): StorageStatus {
  let usedBytes = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key) {
        const value = localStorage.getItem(key);
        if (value) {
          usedBytes += (key.length + value.length) * 2; // UTF-16
        }
      }
    }
  } catch {
    // If we can't enumerate, estimate 0
  }

  // Most browsers allow ~5-10MB; use 5MB as conservative estimate
  const estimatedLimitBytes = 5 * 1024 * 1024;
  const usagePercent = (usedBytes / estimatedLimitBytes) * 100;

  return { usedBytes, estimatedLimitBytes, usagePercent };
}

export function canStore(dataSize: number): boolean {
  const status = getStorageStatus();
  const remainingBytes = status.estimatedLimitBytes - status.usedBytes;
  return dataSize < remainingBytes;
}

export function safeSetItem(key: string, value: string): { success: boolean; error?: string } {
  // Pre-check
  const dataSize = (key.length + value.length) * 2;
  if (!canStore(dataSize)) {
    return {
      success: false,
      error: 'Storage is nearly full. Please delete old profiles to free space.',
    };
  }

  try {
    localStorage.setItem(key, value);
    return { success: true };
  } catch (e) {
    if (e instanceof DOMException && e.name === 'QuotaExceededError') {
      return {
        success: false,
        error: 'Storage is full. Please delete old profiles to free space.',
      };
    }
    return {
      success: false,
      error: `Storage error: ${e instanceof Error ? e.message : 'Unknown error'}`,
    };
  }
}
