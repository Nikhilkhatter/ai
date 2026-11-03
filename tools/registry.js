/**
 * Tool Registry
 * Maps trusted tool names to their implementations and validators,
 * and provides safe execution without eval() or new Function().
 */

import { multiply, multiplyMany } from "./multiply.js";

export const toolRegistry = {
    multiply: {
        description: "Multiplies two numbers together and returns the product.",
        execute: multiply,
        validate: (args) => {
            if (!args || typeof args !== "object") {
                throw new Error("Arguments must be a valid JSON object.");
            }
            const { a, b } = args;
            if (typeof a !== "number" || !Number.isFinite(a)) {
                throw new Error(`Argument 'a' must be a valid finite number. Received: ${JSON.stringify(a)}`);
            }
            if (typeof b !== "number" || !Number.isFinite(b)) {
                throw new Error(`Argument 'b' must be a valid finite number. Received: ${JSON.stringify(b)}`);
            }
            return { a, b };
        }
    },
    multiplyMany: {
        description: "Multiplies an array of multiple numbers together.",
        execute: multiplyMany,
        validate: (args) => {
            if (!args || typeof args !== "object") {
                throw new Error("Arguments must be a valid JSON object.");
            }
            if (!Array.isArray(args.numbers) || args.numbers.length === 0) {
                throw new Error("Argument 'numbers' must be a non-empty array of numbers.");
            }
            for (let i = 0; i < args.numbers.length; i++) {
                const n = args.numbers[i];
                if (typeof n !== "number" || !Number.isFinite(n)) {
                    throw new Error(`Element at index ${i} in 'numbers' must be a valid finite number. Received: ${JSON.stringify(n)}`);
                }
            }
            return { numbers: args.numbers };
        }
    }
};

/**
 * Validates and executes a function call from the model against the trusted registry.
 * Never uses eval() or new Function(). Rejects unknown function names.
 * @param {{ name: string, args: object, id?: string }} functionCall 
 * @returns {Promise<object>} Function response part for Gemini REST API
 */
export async function executeToolCall(functionCall) {
    const { name, args, id } = functionCall;

    // Reject unknown function names
    const tool = toolRegistry[name];
    if (!tool) {
        console.warn(`[Security] Rejected unknown tool invocation: '${name}'`);
        return {
            functionResponse: {
                name,
                response: {
                    error: `Unknown tool '${name}'. Allowed tools: ${Object.keys(toolRegistry).join(", ")}`
                },
                ...(id ? { id } : {})
            }
        };
    }

    try {
        // Validate argument types and numeric values
        const validatedArgs = tool.validate(args);

        // Execute trusted JavaScript function
        const result = await tool.execute(validatedArgs);

        console.log(`[Tool Executed]: ${name}(${JSON.stringify(validatedArgs)}) => ${result}`);

        return {
            functionResponse: {
                name,
                response: {
                    result
                },
                ...(id ? { id } : {})
            }
        };
    } catch (error) {
        console.error(`[Tool Execution Error] in '${name}':`, error.message);
        return {
            functionResponse: {
                name,
                response: {
                    error: error.message || "Failed to execute function."
                },
                ...(id ? { id } : {})
            }
        };
    }
}
