/**
 * Memory Category Taxonomy & Normalization
 * Single source of truth for all memory categories across the application.
 */

export const CANONICAL_CATEGORIES = Object.freeze([
    "preferences",
    "skills",
    "experience",
    "current_learning",
    "projects",
    "general"
]);

/**
 * Aliases mapping common singular forms, hyphenations, and variations
 * to their canonical category names.
 */
export const CATEGORY_ALIASES = Object.freeze({
    // preferences
    "preference": "preferences",
    "preferred": "preferences",
    "choice": "preferences",

    // skills
    "skill": "skills",
    "tech": "skills",
    "technology": "skills",
    "languages": "skills",
    "frameworks": "skills",

    // experience
    "work": "experience",
    "job": "experience",
    "history": "experience",
    "employment": "experience",

    // current_learning
    "learning": "current_learning",
    "current-learning": "current_learning",
    "studying": "current_learning",
    "education": "current_learning",

    // projects
    "project": "projects",
    "portfolio": "projects",

    // general
    "misc": "general",
    "other": "general",
    "fact": "general"
});

/**
 * Normalizes an incoming category string to its canonical form.
 *
 * @param {string} rawCategory
 * @returns {string} Canonical category name
 * @throws {Error} If category is empty or cannot be mapped to a canonical category
 */
export function normalizeCategory(rawCategory) {
    if (typeof rawCategory !== "string" || !rawCategory.trim()) {
        throw new Error("Memory category must be a non-empty string.");
    }

    const cleaned = rawCategory.trim().toLowerCase().replace(/[\s-]+/g, "_");

    if (CANONICAL_CATEGORIES.includes(cleaned)) {
        return cleaned;
    }

    if (Object.hasOwn(CATEGORY_ALIASES, cleaned)) {
        return CATEGORY_ALIASES[cleaned];
    }

    throw new Error(
        `Invalid memory category '${rawCategory}'. Allowed categories: ${CANONICAL_CATEGORIES.join(", ")}`
    );
}

/**
 * Checks whether a given category string is valid (canonical or alias).
 *
 * @param {string} category
 * @returns {boolean}
 */
export function isValidCategory(category) {
    try {
        normalizeCategory(category);
        return true;
    } catch {
        return false;
    }
}

