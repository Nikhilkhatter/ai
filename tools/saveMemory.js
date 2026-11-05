import { addMemory } from "../memory/memoryStore.js";

//Notice that this function doesn't access the JSON file directly. 
// It reuses your existing addMemory() implementation.
export async function saveMemory({ text, category }) {
    const memory = await addMemory({ text, category });

    return {
        success: true,
        message: "Memory saved successfully.",
        id: memory.id,
        text: memory.text,
        category: memory.category
    };
}