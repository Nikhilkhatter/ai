
import {
    addMemory,
    getAllMemories,
    deleteMemory,
    searchMemories
} from "./memory/memoryStore.js";

// Add a memory
await addMemory({
    text: "I prefer JavaScript over Python or TypeScript",
    category: "preference"
});

await addMemory({
    text: "I am learning AI agent engineering.",
    category: "learning"
});

await addMemory({
    text: "I prefer Light mode.",
    category: "preference"
});


// Retrieve all memories
const memories = await getAllMemories();

console.log("\nAll memories:", memories);

// Delete the test memory
//const deleted = await deleteMemory(memory.id);

//console.log("\nMemory deleted:", deleted);

const results = await searchMemories(
    "agent"
);

console.log("Relevant memories:", results);