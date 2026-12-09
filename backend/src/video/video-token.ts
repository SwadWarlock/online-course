import { createHmac, timingSafeEqual } from 'node:crypto';

export interface VideoTokenClaims {
  /** Video (VideoAsset) ID */
  a: string;
  /** Ko'rayotgan foydalanuvchi ID */
  u: string;
  /** Tugash vaqti, UNIX soniyalarda */
  e: number;
}

const b64 = (b: Buffer | string) => Buffer.from(b).toString('base64url');

function sign(payload: string, secret: string): Buffer {
  return createHmac('sha256', secret).update(payload).digest();
}

/** Imzolangan, qisqa muddatli havola tokeni: `<payload>.<imzo>` (HMAC-SHA256). */
export function signVideoToken(claims: VideoTokenClaims, secret: string): string {
  const payload = b64(JSON.stringify(claims));
  return `${payload}.${b64(sign(payload, secret))}`;
}

/**
 * Tokenni tekshiradi. Imzo, muddat va video ID mosligi shart.
 * Noto'g'ri bo'lsa sababini oshkor qilmasdan null qaytaradi.
 */
export function verifyVideoToken(
  token: string | undefined,
  assetId: string,
  secret: string,
  nowSec = Math.floor(Date.now() / 1000),
): VideoTokenClaims | null {
  if (!token || token.length > 1000) return null;
  const [payload, sig, extra] = token.split('.');
  if (!payload || !sig || extra !== undefined) return null;

  const expected = sign(payload, secret);
  const given = Buffer.from(sig, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  try {
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as VideoTokenClaims;
    if (claims.a !== assetId || typeof claims.u !== 'string' || typeof claims.e !== 'number') return null;
    if (claims.e <= nowSec) return null;
    return claims;
  } catch {
    return null;
  }
}
