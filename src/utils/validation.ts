/**
 * Input validation utilities
 */

export const LIMITS = {
  PROFILE_NAME_MAX: 50,
  USER_MESSAGE_MAX: 5000,
} as const;

// Characters not safe for filenames/storage keys
const DANGEROUS_CHARS = /[<>:"/\\|?*\x00-\x1f]/g;

export interface ValidationResult {
  valid: boolean;
  error?: string;
  sanitized: string;
}

export function validateProfileName(name: string): ValidationResult {
  const trimmed = name.trim();

  if (!trimmed) {
    return { valid: false, error: 'Profile name is required', sanitized: '' };
  }

  if (trimmed.length > LIMITS.PROFILE_NAME_MAX) {
    return {
      valid: false,
      error: `Profile name must be ${LIMITS.PROFILE_NAME_MAX} characters or less`,
      sanitized: trimmed.substring(0, LIMITS.PROFILE_NAME_MAX),
    };
  }

  const sanitized = trimmed.replace(DANGEROUS_CHARS, '');
  if (sanitized !== trimmed) {
    return {
      valid: true,
      error: undefined,
      sanitized,
    };
  }

  return { valid: true, sanitized };
}

export function validateUserMessage(message: string): ValidationResult {
  const trimmed = message.trim();

  if (!trimmed) {
    return { valid: false, error: 'Message is required', sanitized: '' };
  }

  if (trimmed.length > LIMITS.USER_MESSAGE_MAX) {
    return {
      valid: false,
      error: `Message must be ${LIMITS.USER_MESSAGE_MAX} characters or less`,
      sanitized: trimmed.substring(0, LIMITS.USER_MESSAGE_MAX),
    };
  }

  return { valid: true, sanitized: trimmed };
}

export function validateModelSelection(
  modelName: string | undefined,
  availableModels: Array<{ name: string }>
): { valid: boolean; error?: string } {
  if (!modelName) {
    return { valid: false, error: 'No model selected' };
  }

  const exists = availableModels.some((m) => m.name === modelName);
  if (!exists) {
    return { valid: false, error: `Model "${modelName}" is not available` };
  }

  return { valid: true };
}
