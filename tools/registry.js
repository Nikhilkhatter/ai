/**
 * Tool Registry
 *
 * Maps trusted tool names to their implementations and validators.
 * Validates model-generated arguments before execution.
 * Never uses eval() or new Function().
 */

import { multiply, multiplyMany } from "./multiply.js";
import { getPrimeNumbers } from "./primeNumbers.js";
import { saveMemory } from "./saveMemory.js";
import { normalizeCategory } from "../memory/categories.js";

// Maximum number of values accepted by multiplyMany.
const MAX_MULTIPLY_MANY_ITEMS = 100;

// Maximum span allowed between start and end in getPrimeNumbers to prevent event loop blocking.
const MAX_PRIME_RANGE_SPAN = 100000;

/**
 * Validates that the input is a non-null, non-array object.
 */
function validateArgumentsObject(args) {
    if (
        args === null ||
        typeof args !== "object" ||
        Array.isArray(args)
    ) {
        throw new Error("Arguments must be a valid JSON object.");
    }
}

/**
 * Validates that a calculation result is a finite number.
 */
function validateNumericResult(result) {
    if (typeof result !== "number" || !Number.isFinite(result)) {
        throw new Error(
            "Multiplication returned an invalid result. Expected a finite number."
        );
    }

    return result;
}

/**
 * Validates that prime numbers result is an array of integers.
 */
function validatePrimeNumbersResult(result) {
    if (!Array.isArray(result)) {
        throw new Error(
            "getPrimeNumbers returned an invalid result. Expected an array."
        );
    }

    for (let i = 0; i < result.length; i++) {
        const number = result[i];
        if (typeof number !== "number" || !Number.isInteger(number)) {
            throw new Error(
                `Element at index ${i} in prime numbers result must be a valid integer. Received: ${JSON.stringify(number)}`
            );
        }
    }

    return result;
}

/**
 * Validates that memory operations return a valid response envelope.
 */
function validateMemoryResult(result) {
    if (
        !result ||
        typeof result !== "object" ||
        Array.isArray(result) ||
        typeof result.success !== "boolean" ||
        typeof result.action !== "string"
    ) {
        throw new Error(
            "saveMemory returned an invalid result envelope. Expected object with success and action."
        );
    }

    return result;
}

/**
 * Trusted tool registry.
 *
 * Each tool defines:
 * - description: What the tool does.
 * - execute: Trusted JavaScript implementation.
 * - validate: Validates and normalizes incoming arguments.
 * - validateResult: Validates the execution result.
 */
export const toolRegistry = {
    multiply: {
        description: "Multiplies two numbers together and returns the product.",

        execute: multiply,

        validate: (args) => {
            validateArgumentsObject(args);

            const { a, b } = args;

            if (typeof a !== "number" || !Number.isFinite(a)) {
                throw new Error(
                    `Argument 'a' must be a valid finite number. Received: ${JSON.stringify(a)}`
                );
            }

            if (typeof b !== "number" || !Number.isFinite(b)) {
                throw new Error(
                    `Argument 'b' must be a valid finite number. Received: ${JSON.stringify(b)}`
                );
            }

            return { a, b };
        },

        validateResult: validateNumericResult
    },

    multiplyMany: {
        description: "Multiplies an array of multiple numbers together.",

        execute: multiplyMany,

        validate: (args) => {
            validateArgumentsObject(args);

            const { numbers } = args;

            if (!Array.isArray(numbers) || numbers.length === 0) {
                throw new Error(
                    "Argument 'numbers' must be a non-empty array of numbers."
                );
            }

            if (numbers.length > MAX_MULTIPLY_MANY_ITEMS) {
                throw new Error(
                    `Argument 'numbers' cannot contain more than ${MAX_MULTIPLY_MANY_ITEMS} elements.`
                );
            }

            for (let i = 0; i < numbers.length; i++) {
                const number = numbers[i];

                if (
                    typeof number !== "number" ||
                    !Number.isFinite(number)
                ) {
                    throw new Error(
                        `Element at index ${i} in 'numbers' must be a valid finite number. Received: ${JSON.stringify(number)}`
                    );
                }
            }

            // Return a new object containing only validated arguments.
            return { numbers: [...numbers] };
        },

        validateResult: validateNumericResult
    },

    getPrimeNumbers: {
        description: "Returns all prime numbers between a start and end value, inclusive.",

        execute: getPrimeNumbers,

        validate: (args) => {
            validateArgumentsObject(args);

            const { start, end } = args;

            if (typeof start !== "number" || !Number.isInteger(start)) {
                throw new Error(
                    `Argument 'start' must be a valid integer. Received: ${JSON.stringify(start)}`
                );
            }

            if (typeof end !== "number" || !Number.isInteger(end)) {
                throw new Error(
                    `Argument 'end' must be a valid integer. Received: ${JSON.stringify(end)}`
                );
            }

            if (start > end) {
                throw new Error(
                    `Argument 'start' (${start}) cannot be greater than 'end' (${end}).`
                );
            }

            if (end - start > MAX_PRIME_RANGE_SPAN) {
                throw new Error(
                    `Range between 'start' and 'end' cannot exceed ${MAX_PRIME_RANGE_SPAN}.`
                );
            }

            return { start, end };
        },

        validateResult: validatePrimeNumbersResult
    },

    saveMemory: {
        description: "Saves, updates, or merges user information in persistent memory.",

        execute: saveMemory,

        validate: (args) => {
            validateArgumentsObject(args);

            if (
                typeof args.text !== "string" ||
                !args.text.trim()
            ) {
                throw new Error("Memory text must be a non-empty string.");
            }

            if (args.text.trim().length > 1000) {
                throw new Error("Memory text cannot exceed 1000 characters.");
            }

            // Normalizes aliases (e.g. 'preference' -> 'preferences')
            const category = normalizeCategory(args.category);

            const action = typeof args.action === "string" ? args.action.trim().toLowerCase() : "save";
            const allowedActions = ["save", "add", "update", "merge"];
            if (!allowedActions.includes(action)) {
                throw new Error(`Invalid action '${args.action}'. Allowed: ${allowedActions.join(", ")}`);
            }

            if (action === "update" && (!args.targetId || typeof args.targetId !== "string" || !args.targetId.trim())) {
                throw new Error("Argument 'targetId' is required for action 'update'.");
            }

            if (action === "merge") {
                if (!args.targetId || typeof args.targetId !== "string" || !args.targetId.trim()) {
                    throw new Error("Argument 'targetId' is required for action 'merge'.");
                }
                if (!Array.isArray(args.sourceIds) || args.sourceIds.length === 0) {
                    throw new Error("Argument 'sourceIds' must be a non-empty array of IDs for action 'merge'.");
                }
            }

            return {
                text: args.text.trim(),
                category,
                action,
                targetId: args.targetId ? args.targetId.trim() : null,
                sourceIds: Array.isArray(args.sourceIds) ? args.sourceIds.map(s => String(s).trim()) : null
            };
        },

        validateResult: validateMemoryResult
    }
};

/**
 * Validates and executes a function call received from Gemini.
 *
 * @param {{ name: string, args: object, id?: string }} functionCall
 * @returns {Promise<object>} Gemini-compatible function response part.
 */
export async function executeToolCall(functionCall) {
    // Validate the function call before accessing its properties.
    if (
        functionCall === null ||
        typeof functionCall !== "object" ||
        Array.isArray(functionCall) ||
        typeof functionCall.name !== "string" ||
        !functionCall.name.trim()
    ) {
        throw new Error("Invalid function call received.");
    }

    const { name, args, id } = functionCall;

    if (id !== undefined && typeof id !== "string") {
        throw new Error("Invalid function call ID received.");
    }

    // Safe registry lookup: prevents inherited properties such as
    // constructor, toString, valueOf and __proto__ from being invoked.
    if (!Object.hasOwn(toolRegistry, name)) {
        console.warn(
            `[Security] Rejected unknown tool invocation: '${name}'`
        );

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

    const tool = toolRegistry[name];

    try {
        // 1. Validate incoming arguments.
        const validatedArgs = tool.validate(args);

        // 2. Execute trusted JavaScript implementation.
        const rawResult = await tool.execute(validatedArgs);

        // 3. Validate the result before returning it to Gemini.
        const result = tool.validateResult(rawResult);

        console.log(
            `[Tool Executed]: ${name}(${JSON.stringify(validatedArgs)}) => ${JSON.stringify(result)}`
        );

        // 4. Return a Gemini-compatible function response.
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
        console.error(
            `[Tool Execution Error] in '${name}':`,
            error.message
        );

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
