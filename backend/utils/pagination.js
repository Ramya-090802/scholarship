/**
 * Shared Pagination and Response Formatting Helper
 * Provides uniform query parsing and standard JSON response envelopes across all portal list endpoints.
 */

/**
 * Parses and sanitizes pagination query parameters
 * @param {object} query - Express req.query
 * @param {number} defaultLimit - default items per page (default: 25)
 * @param {number} maxLimit - maximum allowed limit (default: 100)
 * @returns {{ page: number, limit: number, skip: number }}
 */
export function parsePagination(query = {}, defaultLimit = 25, maxLimit = 100) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const requestedLimit = parseInt(query.limit, 10) || defaultLimit;
  const limit = Math.min(maxLimit, Math.max(1, requestedLimit));
  const skip = (page - 1) * limit;

  return { page, limit, skip };
}

/**
 * Formats a paginated items array into standard envelope { items, total, page, limit, totalPages }
 * @param {Array} items - paginated items for the current page
 * @param {number} total - total count across all pages
 * @param {number} page - current page number
 * @param {number} limit - items per page limit
 * @param {object} [extra] - optional additional metadata (e.g. tabCounts, summary)
 * @returns {object}
 */
export function paginateResponse(items = [], total = 0, page = 1, limit = 25, extra = {}) {
  const totalPages = Math.ceil(total / limit) || 1;

  return {
    items,
    total,
    page,
    limit,
    totalPages,
    ...extra,
  };
}

/**
 * Standard error formatter for consistent API responses { error, code?, issues? }
 * @param {string} message - friendly error description
 * @param {string} [code] - machine-readable error code
 * @param {Array} [issues] - zod or validation issues array
 * @returns {object}
 */
export function formatError(message, code = null, issues = null) {
  const payload = {
    error: message,
    message, // backwards compatibility
  };
  if (code) payload.code = code;
  if (issues && Array.isArray(issues) && issues.length > 0) {
    payload.issues = issues;
  }
  return payload;
}

export default {
  parsePagination,
  paginateResponse,
  formatError,
};
