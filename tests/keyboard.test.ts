import { describe, expect, it } from 'vitest';
import { shouldSubmitOnEnter } from '@/lib/keyboard';

const key = (overrides: Partial<Pick<KeyboardEvent, 'key' | 'shiftKey' | 'isComposing' | 'keyCode'>> = {}) => ({
  key: 'Enter', shiftKey: false, isComposing: false, keyCode: 13, ...overrides,
});

describe('Composer keyboard behavior', () => {
  it('submits Enter, but not Shift+Enter or unrelated keys', () => {
    expect(shouldSubmitOnEnter(key())).toBe(true);
    expect(shouldSubmitOnEnter(key({ shiftKey: true }))).toBe(false);
    expect(shouldSubmitOnEnter(key({ key: 'a', keyCode: 65 }))).toBe(false);
  });

  it('does not submit while an input method is composing', () => {
    expect(shouldSubmitOnEnter(key({ isComposing: true }))).toBe(false);
    expect(shouldSubmitOnEnter(key({ keyCode: 229 }))).toBe(false);
  });
});
