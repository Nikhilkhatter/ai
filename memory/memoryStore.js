/**
 * Persistent Memory Store
 * Handles atomic file I/O, category normalization, deduplication, updates, and merging.
 */

import {
    mkdir,
    readFile,
    writeFile,
    rename
} from "node:fs/promises";

import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { normalizeCategory, CANONICAL_CATEGORIES } from "./categories.js";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const LEGACY_MEMORY_FILE = path.join(currentDirectory, "memories.json");
const DATA_DIRECTORY = process.env.MEMORY_DATA_DIR || path.resolve(currentDirectory, "..", "data");
const MEMORY_FILE = path.join(DATA_DIRECTORY, "memories.json");
const TEMP_FILE = `${MEMORY_FILE}.tmp`;

/**
 * Normalizes text for consistent comparison and deduplication.
 * Strips extra whitespace, trailing punctuation, and converts to lowercase.
 *
 * @param {string} text
 * @returns {string}
 */
export function normalizeMemoryText(text) {
    if (typeof text !== "string") return "";
    return text
        .trim()
        .toLowerCase()
        .replace(/[.,/#!$%^&*;:{}=\-_`~()?"']/g, "")
        .replace(/\s+/g, " ");
}

/**
 * Migrates and normalizes legacy memory entries in-memory.
 */
function sanitizeMemoryRecord(memory) {
    let category = "general";
    try {
        category = normalizeCategory(memory.category || "general");
    } catch {
        category = "general";
    }

    return {
        id: memory.id || randomUUID(),
        text: String(memory.text || "").trim(),
        category,
        createdAt: memory.createdAt || new Date().toISOString(),
        updatedAt: memory.updatedAt || memory.createdAt || new Date().toISOString(),
        version: typeof memory.version === "number" ? memory.version : 1
    };
}

/**
 * Reads all saved memories, migrating legacy category formats automatically.
 *
 * @returns {Promise<Array<object>>}
 */
export async function getAllMemories() {
    try {
        const content = await readFile(MEMORY_FILE, "utf-8");
        const parsed = JSON.parse(content);

        if (!Array.isArray(parsed)) {
            throw new Error("Memory storage must contain an array.");
        }

        return parsed.map(sanitizeMemoryRecord);

    } catch (error) {
        if (error.code === "ENOENT") {
            // Check if legacy file exists at memory/memories.json and migrate seamlessly
            try {
                const legacyContent = await readFile(LEGACY_MEMORY_FILE, "utf-8");
                const legacyParsed = JSON.parse(legacyContent);
                if (Array.isArray(legacyParsed)) {
                    const sanitized = legacyParsed.map(sanitizeMemoryRecord);
                    await saveMemories(sanitized);
                    return sanitized;
                }
            } catch (legacyErr) {
                if (legacyErr.code !== "ENOENT") {
                    throw legacyErr;
                }
            }
            return [];
        }
        throw error;
    }
}

/**
 * Persists memories atomically to disk using a temporary file and rename.
 *
 * @param {Array<object>} memories
 */
async function saveMemories(memories) {
    await mkdir(DATA_DIRECTORY, { recursive: true });

    await writeFile(
        TEMP_FILE,
        JSON.stringify(memories, null, 2),
        "utf-8"
    );

    await rename(TEMP_FILE, MEMORY_FILE);
}

/**
 * Adds a new memory with automatic duplicate detection.
 * If an identical memory already exists within the same category, it returns
 * the existing record with action 'deduplicated' without appending a duplicate.
 *
 * @param {object} params
 * @param {string} params.text - The memory text
 * @param {string} [params.category="general"] - The memory category
 * @returns {Promise<{ action: "created"|"deduplicated", memory: object, id: string, text: string, category: string, createdAt: string, updatedAt: string, version: number }>}
 */
export async function addMemory({ text, category = "general" }) {
    if (typeof text !== "string" || !text.trim()) {
        throw new Error("Memory text must be a non-empty string.");
    }

    const cleanCategory = normalizeCategory(category);
    const cleanText = text.trim();
    const normalizedNewText = normalizeMemoryText(cleanText);

    const memories = await getAllMemories();

    // Duplicate detection: exact normalized text match within the same category
    const existing = memories.find(m =>
        m.category === cleanCategory &&
        normalizeMemoryText(m.text) === normalizedNewText
    );

    if (existing) {
        return {
            action: "deduplicated",
            memory: existing,
            id: existing.id,
            text: existing.text,
            category: existing.category,
            createdAt: existing.createdAt,
            updatedAt: existing.updatedAt,
            version: existing.version
        };
    }

    const now = new Date().toISOString();
    const newMemory = {
        id: randomUUID(),
        text: cleanText,
        category: cleanCategory,
        createdAt: now,
        updatedAt: now,
        version: 1
    };

    memories.push(newMemory);
    await saveMemories(memories);

    return {
        action: "created",
        memory: newMemory,
        id: newMemory.id,
        text: newMemory.text,
        category: newMemory.category,
        createdAt: newMemory.createdAt,
        updatedAt: newMemory.updatedAt,
        version: newMemory.version
    };
}

/**
 * Updates an existing memory in-place.
 * Bumps the version number and refreshes the updatedAt timestamp.
 *
 * @param {object} params
 * @param {string} params.id - Target memory UUID
 * @param {string} params.text - New memory text
 * @param {string} [params.category] - Optional updated category
 * @returns {Promise<{ action: "updated", memory: object }>}
 */
export async function updateMemory({ id, text, category }) {
    if (typeof id !== "string" || !id.trim()) {
        throw new Error("Memory ID must be a non-empty string.");
    }

    if (typeof text !== "string" || !text.trim()) {
        throw new Error("Updated memory text must be a non-empty string.");
    }

    const memories = await getAllMemories();
    const index = memories.findIndex(m => m.id === id.trim());

    if (index === -1) {
        throw new Error(`Memory with ID '${id}' not found.`);
    }

    const target = memories[index];
    const cleanCategory = category ? normalizeCategory(category) : target.category;

    const updatedMemory = {
        ...target,
        text: text.trim(),
        category: cleanCategory,
        updatedAt: new Date().toISOString(),
        version: (target.version || 1) + 1
    };

    memories[index] = updatedMemory;
    await saveMemories(memories);

    return {
        action: "updated",
        memory: updatedMemory
    };
}

/**
 * Merges multiple source memories into a target memory, deleting the sources.
 *
 * @param {object} params
 * @param {string} params.targetId - ID of memory to update with merged content
 * @param {Array<string>} params.sourceIds - IDs of redundant memories to delete
 * @param {string} params.mergedText - The combined factual text
 * @param {string} [params.category] - Optional updated category
 * @returns {Promise<{ action: "merged", memory: object, deletedIds: Array<string> }>}
 */
export async function mergeMemories({ targetId, sourceIds, mergedText, category }) {
    if (typeof targetId !== "string" || !targetId.trim()) {
        throw new Error("Target memory ID must be a non-empty string.");
    }

    if (!Array.isArray(sourceIds) || sourceIds.length === 0) {
        throw new Error("sourceIds must be a non-empty array of memory IDs.");
    }

    if (typeof mergedText !== "string" || !mergedText.trim()) {
        throw new Error("Merged memory text must be a non-empty string.");
    }

    const cleanTargetId = targetId.trim();
    const cleanSourceIds = sourceIds.map(s => String(s).trim());

    const memories = await getAllMemories();
    const targetIndex = memories.findIndex(m => m.id === cleanTargetId);

    if (targetIndex === -1) {
        throw new Error(`Target memory with ID '${cleanTargetId}' not found.`);
    }

    const target = memories[targetIndex];
    const cleanCategory = category ? normalizeCategory(category) : target.category;

    const updatedTarget = {
        ...target,
        text: mergedText.trim(),
        category: cleanCategory,
        updatedAt: new Date().toISOString(),
        version: (target.version || 1) + 1
    };

    // Remove source IDs (excluding targetId itself if passed in sourceIds)
    const sourceIdSet = new Set(cleanSourceIds.filter(id => id !== cleanTargetId));
    const filteredMemories = memories.filter(m => !sourceIdSet.has(m.id));
    const finalIndex = filteredMemories.findIndex(m => m.id === cleanTargetId);
    filteredMemories[finalIndex] = updatedTarget;

    await saveMemories(filteredMemories);

    return {
        action: "merged",
        memory: updatedTarget,
        deletedIds: [...sourceIdSet]
    };
}

/**
 * Deletes a memory using its ID.
 *
 * @param {string} id
 * @returns {Promise<boolean>}
 */
export async function deleteMemory(id) {
    if (typeof id !== "string" || !id.trim()) {
        return false;
    }

    const cleanId = id.trim();
    const memories = await getAllMemories();
    const updated = memories.filter(m => m.id !== cleanId);

    if (updated.length === memories.length) {
        return false;
    }

    await saveMemories(updated);
    return true;
}

/**
 * Searches memories matching query keywords across text and category.
 * Sorted by relevance score, with more recently updated memories breaking ties.
 *
 * @param {string} query
 * @param {number} [limit=5]
 * @returns {Promise<Array<object>>}
 */
export async function searchMemories(query, limit = 5) {
    if (typeof query !== "string" || !query.trim()) {
        throw new Error("Search query must be a non-empty string.");
    }

    if (!Number.isInteger(limit) || limit < 1) {
        throw new Error("Limit must be a positive integer.");
    }

    const memories = await getAllMemories();
    const queryWords = query
        .toLowerCase()
        .split(/\W+/)
        .filter(word => word.length > 2);

    const scored = memories.map(memory => {
        const searchableText = `${memory.text} ${memory.category}`.toLowerCase();
        const score = queryWords.reduce((total, word) => {
            return total + (searchableText.includes(word) ? 1 : 0);
        }, 0);

        return { ...memory, score };
    });

    return scored
        .filter(m => m.score > 0)
        .sort((a, b) => b.score - a.score || new Date(b.updatedAt) - new Date(a.updatedAt))
        .slice(0, limit);
}
