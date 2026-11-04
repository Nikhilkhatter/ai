import {
    addMemory,
    searchMemories
} from "./memory/memoryStore.js";

await addMemory({
    text: "I prefer JavaScript over Python.",
    category: "preference"
});

await addMemory({
    text: "I am learning AI agent engineering.",
    category: "learning"
});

await addMemory({
    text: "I prefer dark mode.",
    category: "preference"
});

const results = await searchMemories(
    "JavaScript"
);

console.log("Relevant memories:", results);