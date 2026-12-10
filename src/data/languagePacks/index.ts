import type { LanguageCode } from '../../types/domain';
import enNgJson from './en-NG.json';
import haNgJson from './ha-NG.json';
import rwRwJson from './rw-RW.json';
import swKeJson from './sw-KE.json';
import yoNgJson from './yo-NG.json';
import { SUPPORTED_LANGUAGE_CODES, type LanguagePack } from './schema';

export * from './schema';

/** Registry of all five bundled Grade 1 language packs keyed by LanguageCode. */
export const LANGUAGE_PACKS: Record<LanguageCode, LanguagePack> = {
  'en-NG': enNgJson as unknown as LanguagePack,
  'yo-NG': yoNgJson as unknown as LanguagePack,
  'ha-NG': haNgJson as unknown as LanguagePack,
  'rw-RW': rwRwJson as unknown as LanguagePack,
  'sw-KE': swKeJson as unknown as LanguagePack,
};

/** Returns the language pack for the requested LanguageCode, throwing if unsupported. */
export function getLanguagePack(code: LanguageCode): LanguagePack {
  const pack = LANGUAGE_PACKS[code];
  if (!pack) {
    throw new Error(`Unsupported language pack: ${String(code)}`);
  }
  return pack;
}

/** Lists all bundled language packs in canonical supported order. */
export function listLanguagePacks(): LanguagePack[] {
  return SUPPORTED_LANGUAGE_CODES.map((code) => LANGUAGE_PACKS[code]);
}
