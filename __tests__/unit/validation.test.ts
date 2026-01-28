import { validateProfileName, validateUserMessage, validateModelSelection, LIMITS } from '../../src/utils/validation';

describe('validateProfileName', () => {
  it('accepts valid names', () => {
    const result = validateProfileName('My Profile');
    expect(result.valid).toBe(true);
    expect(result.sanitized).toBe('My Profile');
  });

  it('rejects empty names', () => {
    expect(validateProfileName('').valid).toBe(false);
    expect(validateProfileName('   ').valid).toBe(false);
  });

  it('rejects names over limit', () => {
    const long = 'a'.repeat(LIMITS.PROFILE_NAME_MAX + 1);
    const result = validateProfileName(long);
    expect(result.valid).toBe(false);
    expect(result.sanitized.length).toBe(LIMITS.PROFILE_NAME_MAX);
  });

  it('sanitizes dangerous characters', () => {
    const result = validateProfileName('my<profile>');
    expect(result.valid).toBe(true);
    expect(result.sanitized).toBe('myprofile');
  });

  it('trims whitespace', () => {
    const result = validateProfileName('  hello  ');
    expect(result.valid).toBe(true);
    expect(result.sanitized).toBe('hello');
  });
});

describe('validateUserMessage', () => {
  it('accepts valid messages', () => {
    const result = validateUserMessage('Hello world');
    expect(result.valid).toBe(true);
  });

  it('rejects empty messages', () => {
    expect(validateUserMessage('').valid).toBe(false);
  });

  it('rejects messages over limit', () => {
    const long = 'a'.repeat(LIMITS.USER_MESSAGE_MAX + 1);
    const result = validateUserMessage(long);
    expect(result.valid).toBe(false);
  });

  it('accepts messages at exact limit', () => {
    const exact = 'a'.repeat(LIMITS.USER_MESSAGE_MAX);
    expect(validateUserMessage(exact).valid).toBe(true);
  });
});

describe('validateModelSelection', () => {
  const models = [{ name: 'llama3' }, { name: 'gpt-4' }];

  it('accepts valid model', () => {
    expect(validateModelSelection('llama3', models).valid).toBe(true);
  });

  it('rejects undefined model', () => {
    expect(validateModelSelection(undefined, models).valid).toBe(false);
  });

  it('rejects model not in list', () => {
    const result = validateModelSelection('nonexistent', models);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('nonexistent');
  });
});
