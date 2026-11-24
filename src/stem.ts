import { stemmer } from "stemmer";

/**
 * Lowercased Porter stems of the words in `text`, so different forms of a word
 * compare equal: "Ideals of rings" → ideal, of, ring.
 */
export function stems(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9]+/g) ?? []).map((word) => stemmer(word));
}
