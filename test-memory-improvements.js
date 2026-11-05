/**
 * Test Suite: Memory Improvements & Storage Modernization
 * Covers: Category normalization, duplicate detection, memory updates, merging,
 * tool execution integrity (validateResult fix), and context builder formatting.
 */

import {
    normalizeCategory,
    isValidCategory,
    CANONICAL_CATEGORIES
} from "./memory/categories.js";

import {
    addMemory,
    getAllMemories,
    updateMemory,
    mergeMemories,
    deleteMemory,
    searchMemories,
    normalizeMemoryText
} from "./memory/memoryStore.js";

import { executeToolCall } from "./tools/registry.js";
import { buildContext } from "./memory/contextBuilder.js";

async function runMemoryTestSuite() {
    console.log("==================================================");
    console.log("   RUNNING MEMORY SUBSYSTEM TEST SUITE           ");
    console.log("==================================================\n");

    let passed = 0;
    let failed = 0;

    function assert(desc, condition, details = "") {
        if (condition) {
            console.log(`[PASS] ${desc}`);
            passed++;
        } else {
            console.error(`[FAIL] ${desc} - ${details}`);
            failed++;
        }
    }

    // ----------------------------------------------------
    // Test 1: Category Normalization & Aliases
    // ----------------------------------------------------
    console.log("--- Test 1: Category Normalization & Aliases ---");
    assert("preferences is canonical", CANONICAL_CATEGORIES.includes("preferences"));
    assert("current_learning is canonical", CANONICAL_CATEGORIES.includes("current_learning"));

    assert("Normalizes 'preference' -> 'preferences'", normalizeCategory("preference") === "preferences");
    assert("Normalizes 'PREFERENCES' -> 'preferences'", normalizeCategory("PREFERENCES") === "preferences");
    assert("Normalizes 'skill' -> 'skills'", normalizeCategory("skill") === "skills");
    assert("Normalizes 'learning' -> 'current_learning'", normalizeCategory("learning") === "current_learning");
    assert("Normalizes 'current-learning' -> 'current_learning'", normalizeCategory("current-learning") === "current_learning");
    assert("Normalizes 'project' -> 'projects'", normalizeCategory("project") === "projects");
    assert("Normalizes 'work' -> 'experience'", normalizeCategory("work") === "experience");
    assert("isValidCategory('preference') is true", isValidCategory("preference") === true);
    assert("isValidCategory('invalid_junk') is false", isValidCategory("invalid_junk") === false);

    let caughtCatError = false;
    try {
        normalizeCategory("invalid_unknown_cat");
    } catch {
        caughtCatError = true;
    }
    assert("Rejects unknown category string", caughtCatError === true);

    // ----------------------------------------------------
    // Test 2: Text Normalization Helper
    // ----------------------------------------------------
    console.log("\n--- Test 2: Text Normalization Helper ---");
    const t1 = normalizeMemoryText("  I prefer JavaScript, TypeScript!  ");
    const t2 = normalizeMemoryText("i prefer javascript typescript");
    assert("Normalizes punctuation and casing", t1 === t2);

    // ----------------------------------------------------
    // Test 3: Duplicate Detection in addMemory
    // ----------------------------------------------------
    console.log("\n--- Test 3: Duplicate Detection in addMemory ---");
    const uniqueText = `Test Memory ${Date.now()}`;
    const firstAdd = await addMemory({
        text: uniqueText,
        category: "preference" // Tests alias normalization in store!
    });

    assert("First add creates new memory", firstAdd.action === "created");
    assert("Category was normalized to 'preferences'", firstAdd.memory.category === "preferences");
    assert("Initial version is 1", firstAdd.memory.version === 1);
    assert("createdAt and updatedAt are set", Boolean(firstAdd.memory.createdAt && firstAdd.memory.updatedAt));

    const duplicateAdd = await addMemory({
        text: uniqueText + "   ", // Slight whitespace variation
        category: "preferences"
    });

    assert("Second add detects duplicate", duplicateAdd.action === "deduplicated");
    assert("Retains identical memory ID", duplicateAdd.memory.id === firstAdd.memory.id);

    // ----------------------------------------------------
    // Test 4: Memory In-Place Updates
    // ----------------------------------------------------
    console.log("\n--- Test 4: Memory Updates ---");
    const updateResult = await updateMemory({
        id: firstAdd.memory.id,
        text: uniqueText + " (Updated Version)",
        category: "preferences"
    });

    assert("Update returns action 'updated'", updateResult.action === "updated");
    assert("Text was updated", updateResult.memory.text.includes("(Updated Version)"));
    assert("Version bumped to 2", updateResult.memory.version === 2);
    assert("Preserves original memory ID", updateResult.memory.id === firstAdd.memory.id);

    // ----------------------------------------------------
    // Test 5: Memory Merging
    // ----------------------------------------------------
    console.log("\n--- Test 5: Memory Merging ---");
    const memToMerge1 = await addMemory({ text: `Skill Alpha ${Date.now()}`, category: "skills" });
    const memToMerge2 = await addMemory({ text: `Skill Beta ${Date.now()}`, category: "skills" });

    const mergeResult = await mergeMemories({
        targetId: memToMerge1.memory.id,
        sourceIds: [memToMerge2.memory.id],
        mergedText: "Combined Skill Alpha and Beta",
        category: "skills"
    });

    assert("Merge returns action 'merged'", mergeResult.action === "merged");
    assert("Target memory text is updated", mergeResult.memory.text === "Combined Skill Alpha and Beta");
    assert("Source ID reported in deletedIds", mergeResult.deletedIds.includes(memToMerge2.memory.id));

    const allAfterMerge = await getAllMemories();
    const sourceStillExists = allAfterMerge.some(m => m.id === memToMerge2.memory.id);
    assert("Source memory was deleted from storage", sourceStillExists === false);

    // Clean up test memories
    await deleteMemory(firstAdd.memory.id);
    await deleteMemory(memToMerge1.memory.id);

    // ----------------------------------------------------
    // Test 6: Tool Execution & validateResult Integrity
    // ----------------------------------------------------
    console.log("\n--- Test 6: saveMemory Tool Execution & validateResult Fix ---");
    const toolCallSave = await executeToolCall({
        name: "saveMemory",
        args: {
            text: `Tool Test Fact ${Date.now()}`,
            category: "learning", // Should normalize to current_learning
            action: "save"
        },
        id: "call_save_1"
    });

    assert("saveMemory executes without throwing validateResult error",
        toolCallSave.functionResponse?.response?.error === undefined &&
        toolCallSave.functionResponse?.response?.result?.success === true
    );
    assert("saveMemory response action is 'created'",
        toolCallSave.functionResponse?.response?.result?.action === "created"
    );
    assert("saveMemory category normalized to 'current_learning'",
        toolCallSave.functionResponse?.response?.result?.category === "current_learning"
    );

    const createdId = toolCallSave.functionResponse?.response?.result?.id;

    // Test tool update
    const toolCallUpdate = await executeToolCall({
        name: "saveMemory",
        args: {
            text: `Tool Test Fact Updated ${Date.now()}`,
            category: "current_learning",
            action: "update",
            targetId: createdId
        },
        id: "call_save_update"
    });

    assert("saveMemory update action succeeds via tool call",
        toolCallUpdate.functionResponse?.response?.result?.action === "updated" &&
        toolCallUpdate.functionResponse?.response?.result?.memory?.version === 2
    );

    // Test tool invalid category rejection
    const toolCallInvalidCat = await executeToolCall({
        name: "saveMemory",
        args: {
            text: "Valid text",
            category: "totally_invalid_category"
        },
        id: "call_invalid_cat"
    });

    assert("Rejects invalid category with error payload",
        typeof toolCallInvalidCat.functionResponse?.response?.error === "string"
    );

    // Clean up
    if (createdId) {
        await deleteMemory(createdId);
    }

    // ----------------------------------------------------
    // Test 7: Context Builder Formatting
    // ----------------------------------------------------
    console.log("\n--- Test 7: Context Builder Formatting ---");
    const context = await buildContext("JavaScript", []);
    assert("Context contains systemInstruction", typeof context.systemInstruction === "string");
    assert("Instruction contains STORED MEMORIES block", context.systemInstruction.includes("STORED MEMORIES:"));
    assert("Instruction guides on update action", context.systemInstruction.includes("action: \"update\""));

    console.log("\n==================================================");
    console.log(`TEST RESULTS: ${passed} Passed, ${failed} Failed`);
    console.log("==================================================");

    if (failed > 0) {
        process.exit(1);
    }
}

runMemoryTestSuite();

