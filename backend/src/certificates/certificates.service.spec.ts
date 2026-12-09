import { newCertificateCode, normalizeCertificateCode } from './certificates.service.js';

describe('sertifikat kodi', () => {
  it('format 4-4-4 va noaniq belgilarsiz', () => {
    for (let i = 0; i < 200; i++) {
      const code = newCertificateCode();
      expect(code).toMatch(/^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
      expect(code).not.toMatch(/[01OIL]/);
    }
  });

  it('kodlar takrorlanmaydi (tasodifiy)', () => {
    expect(new Set(Array.from({ length: 1000 }, () => newCertificateCode())).size).toBe(1000);
  });

  it('kiritish normallashtiriladi: kichik harf, bo‘shliq, defis farqi qilmaydi', () => {
    expect(normalizeCertificateCode('k7m2-9qxa-r4td')).toBe('K7M2-9QXA-R4TD');
    expect(normalizeCertificateCode(' K7M2 9QXA R4TD ')).toBe('K7M2-9QXA-R4TD');
    expect(normalizeCertificateCode('K7M29QXAR4TD')).toBe('K7M2-9QXA-R4TD');
  });

  it('noto‘g‘ri kodlar rad etiladi', () => {
    for (const bad of ['', 'K7M2', 'K7M2-9QXA-R4T', 'K7M2-9QXA-R4TDD', 'K0M2-9QXA-R4TD', "K7M2-9QXA-R4T'", '../../etc/passwd']) {
      expect(normalizeCertificateCode(bad)).toBeNull();
    }
  });
});
