import crypto from 'crypto';

const SESSION_PREFIX = 'asmt_';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

// Signing secret from server environment with cryptographically random per-boot fallback
const SESSION_SECRET =
  process.env.AUTH_SESSION_SECRET && process.env.AUTH_SESSION_SECRET.length >= 32
    ? process.env.AUTH_SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

// In-memory revoked token IDs (until natural expiry) for instant logout invalidation
const revokedJtis = new Map<string, number>();

setInterval(() => {
  const nowSec = Math.floor(Date.now() / 1000);
  for (const [jti, exp] of revokedJtis.entries()) {
    if (exp <= nowSec) {
      revokedJtis.delete(jti);
    }
  }
}, 15 * 60 * 1000).unref();

export interface SessionPayload {
  uid: string;
  email: string;
  name?: string;
  jti: string;
  iat: number;
  exp: number;
}

/**
 * Hashes a user password with Node's native scrypt + 16-byte random salt.
 */
export function hashPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(`scrypt$${salt}$${derivedKey.toString('hex')}`);
    });
  });
}

/**
 * Verifies a plaintext password against a stored scrypt hash using timing-safe comparison.
 */
export function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  return new Promise((resolve) => {
    const parts = storedHash.split('$');
    if (parts.length !== 3 || parts[0] !== 'scrypt') {
      resolve(false);
      return;
    }
    const [, salt, keyHex] = parts;
    const expectedBuffer = Buffer.from(keyHex, 'hex');
    crypto.scrypt(password, salt, expectedBuffer.length, (err, derivedKey) => {
      if (err || derivedKey.length !== expectedBuffer.length) {
        resolve(false);
        return;
      }
      resolve(crypto.timingSafeEqual(derivedKey, expectedBuffer));
    });
  });
}

/**
 * Mints a signed HMAC-SHA256 Bearer session token for email/password authenticated users.
 */
export function createSessionToken(user: { uid: string; email: string; name?: string }): {
  token: string;
  expiresAt: string;
} {
  const now = Math.floor(Date.now() / 1000);
  const exp = now + SESSION_TTL_SECONDS;
  const payload: SessionPayload = {
    uid: user.uid,
    email: user.email,
    name: user.name,
    jti: crypto.randomBytes(16).toString('hex'),
    iat: now,
    exp,
  };

  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');

  return {
    token: `${SESSION_PREFIX}${encodedPayload}.${signature}`,
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

export function isServerSessionToken(token: string): boolean {
  return token.startsWith(SESSION_PREFIX);
}

/**
 * Verifies signature, expiration, and revocation status of a server-issued session token.
 */
export function verifySessionToken(token: string): SessionPayload | null {
  if (!isServerSessionToken(token)) return null;

  const raw = token.slice(SESSION_PREFIX.length);
  const dotIdx = raw.indexOf('.');
  if (dotIdx <= 0) return null;

  const encodedPayload = raw.slice(0, dotIdx);
  const providedSig = raw.slice(dotIdx + 1);
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');

  const sigBufA = Buffer.from(providedSig, 'utf8');
  const sigBufB = Buffer.from(expectedSig, 'utf8');
  if (sigBufA.length !== sigBufB.length || !crypto.timingSafeEqual(sigBufA, sigBufB)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as SessionPayload;

    const now = Math.floor(Date.now() / 1000);
    if (!parsed.uid || !parsed.email || !parsed.jti || !parsed.exp || parsed.exp <= now) {
      return null;
    }
    if (revokedJtis.has(parsed.jti)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function revokeSessionToken(token: string): boolean {
  const payload = verifySessionToken(token);
  if (!payload) return false;
  revokedJtis.set(payload.jti, payload.exp);
  return true;
}
