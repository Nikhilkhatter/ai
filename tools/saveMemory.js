/**
 * saveMemory Tool Implementation
 * Dispatches add, update, and merge requests to the persistent memory store.
 */

import {
    addMemory,
    updateMemory,
    mergeMemories
} from "../memory/memoryStore.js";

export async function saveMemory({
    text,
    category,
    action = "save",
    targetId = null,
    sourceIds = null
}) {
    const cleanAction = typeof action === "string" ? action.trim().toLowerCase() : "save";

    if (cleanAction === "update") {
        if (!targetId || typeof targetId !== "string" || !targetId.trim()) {
            throw new Error("Argument 'targetId' is required when action is 'update'.");
        }

        const result = await updateMemory({ id: targetId.trim(), text, category });
        return {
            success: true,
            action: result.action,
            message: `Memory '${targetId.trim()}' successfully updated.`,
            id: result.memory.id,
            text: result.memory.text,
            category: result.memory.category,
            memory: result.memory
        };
    }

    if (cleanAction === "merge") {
        if (!targetId || typeof targetId !== "string" || !targetId.trim()) {
            throw new Error("Argument 'targetId' is required when action is 'merge'.");
        }

        if (!Array.isArray(sourceIds) || sourceIds.length === 0) {
            throw new Error("Argument 'sourceIds' must be a non-empty array of IDs when action is 'merge'.");
        }

        const result = await mergeMemories({
            targetId: targetId.trim(),
            sourceIds,
            mergedText: text,
            category
        });

        return {
            success: true,
            action: result.action,
            message: `Memories merged into '${targetId.trim()}'. Redundant memories removed: ${result.deletedIds.join(", ")}`,
            id: result.memory.id,
            text: result.memory.text,
            category: result.memory.category,
            memory: result.memory,
            deletedIds: result.deletedIds
        };
    }

    // Default: 'save' / 'add' (with automatic duplicate detection)
    const result = await addMemory({ text, category });

    return {
        success: true,
        action: result.action,
        message: result.action === "deduplicated"
            ? "Identical memory already exists. No duplicate created."
            : "Memory saved successfully.",
        id: result.memory.id,
        text: result.memory.text,
        category: result.memory.category,
        memory: result.memory
    };
}
