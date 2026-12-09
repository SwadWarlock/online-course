import { normalizeUzPhone } from './phone.js';

describe('normalizeUzPhone', () => {
  it.each([
    ['+998 90 123 45 67', '+998901234567'],
    ['998901234567', '+998901234567'],
    ['90-123-45-67', '+998901234567'],
    ['901234567', '+998901234567'],
  ])('%s → %s', (input, expected) => {
    expect(normalizeUzPhone(input)).toBe(expected);
  });

  it.each(['', '123', '+7 999 123 45 67', '+998 0 123 45 67', 'abc'])(
    '%s noto‘g‘ri',
    (input) => {
      expect(normalizeUzPhone(input)).toBeNull();
    },
  );
});
