/**
 * Confidence score normalization utilities.
 * extraction.js stores confidence as { overall: 0-1, fields: { ... } },
 * while verifier dashboards expect 0-100 percentage scores (or null when unavailable).
 */

/**
 * Normalizes a single confidence value (0-1 float or 0-100 number) to an integer 0-100, or null.
 */
export function normalizeConfidenceScore(value) {
  if (value === undefined || value === null || value === "") return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return null;
  if (num <= 1) {
    return Math.round(num * 100);
  }
  return Math.round(Math.min(100, num));
}

/**
 * Normalizes Document.confidence ({ overall, fields } or scalar) to { overall: number|null, fields: Record<string, number|null> }.
 */
export function normalizeDocumentConfidence(rawConfidence) {
  if (rawConfidence === undefined || rawConfidence === null) {
    return { overall: null, fields: {} };
  }

  if (typeof rawConfidence === "number" || typeof rawConfidence === "string") {
    return {
      overall: normalizeConfidenceScore(rawConfidence),
      fields: {},
    };
  }

  if (typeof rawConfidence === "object") {
    const overall = normalizeConfidenceScore(rawConfidence.overall);
    const fields = {};
    if (rawConfidence.fields && typeof rawConfidence.fields === "object") {
      for (const [key, val] of Object.entries(rawConfidence.fields)) {
        const normalized = normalizeConfidenceScore(val);
        if (normalized !== null) {
          fields[key] = normalized;
        }
      }
    }
    return { overall, fields };
  }

  return { overall: null, fields: {} };
}

export default {
  normalizeConfidenceScore,
  normalizeDocumentConfidence,
};
