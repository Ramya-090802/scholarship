/**
 * Matching & Relevance Sorting Service (Section 4.8)
 *
 * Implements deterministic keyword relevance scoring for sorting scholarship cards.
 * Configured as a modular interface that can be upgraded to vector embeddings in the future.
 * Strictly adheres to Principle 1: Never surfaces relevance as an eligibility percentage.
 */

const STOP_WORDS = new Set([
  "a", "an", "the", "in", "on", "at", "for", "to", "of", "and", "or", "by", "with", "is", "are"
]);

/**
 * Tokenizes text into searchable lowercase keywords, excluding trivial stop words.
 */
export function tokenizeQuery(text = "") {
  if (!text || typeof text !== "string") return [];
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));
}

/**
 * Computes raw keyword relevance score for a scholarship.
 * Weights:
 * - Title match: 5.0
 * - Provider match: 3.0
 * - Description match: 2.0
 * - Categories / Level / State matches: 1.5
 *
 * @returns {number} Raw relevance score (never a percentage)
 */
export function calculateRelevanceScore(scholarship, query = "") {
  const tokens = tokenizeQuery(query);
  if (tokens.length === 0) return 0;

  const title = (scholarship.title || "").toLowerCase();
  const provider = (scholarship.provider || "").toLowerCase();
  const description = (scholarship.description || "").toLowerCase();
  const states = (scholarship.eligibleStates || []).map((s) => s.toLowerCase()).join(" ");
  const levels = (scholarship.eligibleEducationLevels || []).map((l) => l.toLowerCase()).join(" ");
  const categories = (scholarship.eligibleCategories || []).map((c) => c.toLowerCase()).join(" ");

  let score = 0;

  for (const token of tokens) {
    if (title.includes(token)) score += 5.0;
    if (provider.includes(token)) score += 3.0;
    if (description.includes(token)) score += 2.0;
    if (states.includes(token) || levels.includes(token) || categories.includes(token)) {
      score += 1.5;
    }
  }

  return score;
}

/**
 * Sorts an array of items by computed relevance score (descending).
 */
export function sortByRelevance(items, query = "") {
  if (!query || !query.trim()) return items;

  return [...items].sort((a, b) => {
    const sA = a.scholarship ? a.scholarship : a;
    const sB = b.scholarship ? b.scholarship : b;
    const scoreA = calculateRelevanceScore(sA, query);
    const scoreB = calculateRelevanceScore(sB, query);
    return scoreB - scoreA;
  });
}

export default {
  tokenizeQuery,
  calculateRelevanceScore,
  sortByRelevance,
};
