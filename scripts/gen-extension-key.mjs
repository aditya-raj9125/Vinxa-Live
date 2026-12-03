#!/usr/bin/env node
import { generateKeyPairSync, createHash } from 'node:crypto';

/**
 * Generates an RSA-2048 keypair for MV3 manifest pinning.
 * Prints ONLY the base64 public key and derived 32-char extension ID.
 * The private key is intentionally discarded so it never touches git.
 */
const { publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'der' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

const base64PublicKey = publicKey.toString('base64');
const digest = createHash('sha256').update(publicKey).digest();
const extensionId = Array.from(digest.subarray(0, 16))
  .map((byte) => {
    const hi = (byte >> 4) & 0x0f;
    const lo = byte & 0x0f;
    return String.fromCharCode(97 + hi) + String.fromCharCode(97 + lo);
  })
  .join('');

console.log(`VINXA_EXTENSION_KEY=${base64PublicKey}`);
console.log(`VINXA_EXTENSION_ID=${extensionId}`);
