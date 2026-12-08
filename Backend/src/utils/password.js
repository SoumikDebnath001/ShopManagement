import argon2 from 'argon2';
import crypto from 'crypto';

// Argon2id is the current OWASP first choice for password hashing. It is slow and
// memory-hard on purpose, so stolen hashes are very expensive to crack on GPUs.
// The salt is random per password and stored inside the hash string.
const HASH_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 65536, // 64 MiB
  timeCost: 3,
  parallelism: 4,
};

export const hashPassword = (plain) => argon2.hash(plain, HASH_OPTIONS);

// Old accounts were stored as unsalted SHA-256 (64 hex chars). They still verify,
// and the caller upgrades them to Argon2id on the next successful login.
const LEGACY_SHA256 = /^[a-f0-9]{64}$/;

export const verifyPassword = async (storedHash, plain) => {
  if (LEGACY_SHA256.test(storedHash)) {
    const candidate = crypto.createHash('sha256').update(plain).digest();
    const ok = crypto.timingSafeEqual(candidate, Buffer.from(storedHash, 'hex'));
    return { ok, needsRehash: ok };
  }
  try {
    const ok = await argon2.verify(storedHash, plain);
    return { ok, needsRehash: ok && argon2.needsRehash(storedHash, HASH_OPTIONS) };
  } catch {
    return { ok: false, needsRehash: false };
  }
};

// Login runs a real hash check even when the email does not exist, so response
// time does not reveal which emails are registered.
let dummyHash;
export const burnPasswordCheck = async (plain) => {
  dummyHash ??= await hashPassword(crypto.randomBytes(16).toString('hex'));
  await argon2.verify(dummyHash, plain).catch(() => {});
};
