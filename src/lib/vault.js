// Encryption shared by the build script (Node) and the app (browser).
import cryptoEngine from 'staticrypt/lib/cryptoEngine.js';
import codecLib from 'staticrypt/lib/codec.js';

const codec = codecLib.init(cryptoEngine);

// One shared login: both fields together form the passphrase.
export const passphrase = (username, password) => `${username.trim().toLowerCase()}\n${password}`;

export const deriveKey = (username, password, salt) =>
  cryptoEngine.hashPassword(passphrase(username, password), salt);

export const seal = (text, key) => codec.encodeWithHashedPassword(text, key);

export async function open(sealed, key, salt) {
  // "2" skips StatiCrypt's retries for passwords hashed by its older versions.
  const result = await codec.decode(sealed, key, salt, 2);
  if (!result.success) throw new Error('Wrong key');
  return result.decoded;
}

// Article file names are derived with the key, so they cannot be guessed from real titles.
export const opaqueId = async (key, name) => (await cryptoEngine.signMessage(key, name)).slice(0, 16);

export const newSalt = () => cryptoEngine.generateRandomSalt();
