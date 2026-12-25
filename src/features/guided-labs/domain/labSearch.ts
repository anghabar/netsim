import type { LabListing } from './catalog';
import { LAB_SEARCH_TEXT } from './labSearchIndex';

/** True when every word of the query appears in the lab title, topic, level or commands. */
export function labMatchesSearch(listing: LabListing, query: string): boolean {
  const words = query.trim().toLowerCase().split(/\s+/).filter((word) => word.length > 0);
  if (words.length === 0) return true;
  const haystack = [
    listing.id,
    listing.title,
    listing.summary,
    listing.level,
    LAB_SEARCH_TEXT[listing.id] ?? '',
  ]
    .join(' ')
    .toLowerCase();
  return words.every((word) => haystack.includes(word));
}
