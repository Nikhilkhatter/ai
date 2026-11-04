import dotenv from "dotenv";
import readline from "node:readline";
import { stdin as input, stdout as output } from "node:process";

// Import modular tool components from their dedicated files
import { toolDeclarations } from "./tools/declarations.js";
import { multiply, multiplyMany } from "./tools/multiply.js";
import { getPrimeNumbers } from "./tools/primeNumbers.js";
import { toolRegistry, executeToolCall } from "./tools/registry.js";

// Re-export for external consumers or tests
export { toolDeclarations, multiply, multiplyMany, getPrimeNumbers, toolRegistry, executeToolCall };

dotenv.config();

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const API_URL =
    `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

// ============================================================================
// Gemini API Integration: Sends prompts and receives function calls
// ============================================================================
/**
 * Sends conversation messages and tool declarations to Gemini REST API.
 * @param {Array<object>} contents 
 * @param {Array<object>} [tools] 
 * @returns {Promise<object>} Complete candidate content object from Gemini
 */
export async function callGeminiApi(contents, tools = null) {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
        throw new Error("GEMINI_API_KEY is missing. Please set GEMINI_API_KEY in your .env file.");
    }

    const payload = {
        contents
    };

    if (tools && tools.length > 0) {
        payload.tools = tools;
    }

    try {
        const response = await fetch(API_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": apiKey
            },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(120000)
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                `Gemini API Error (${response.status}): ${data.error?.message || "Unknown error"}`
            );
        }

        const candidate = data.candidates?.[0];
        if (!candidate || !candidate.content) {
            const finishReason = candidate?.finishReason;
            if (finishReason) {
                throw new Error(`Gemini response stopped: ${finishReason}`);
            }
            throw new Error("Gemini returned no content or candidates.");
        }

        // Return candidate.content unmodified to preserve thought signatures and original parts
        return candidate.content;

    } catch (error) {
        if (error.name === "TimeoutError" || error.name === "AbortError") {
            throw new Error("Gemini request timed out");
        }

        throw error;
    }
}

// Backward-compatible alias
export const generateResponse = callGeminiApi;

// ============================================================================
// Conversation Manager: Maintains user, model, and tool-response history
// ============================================================================
/**
 * Executes a single conversational agent turn with maximum tool-round protection.
 * Incomplete cycles (errors or exceeded tool-calling rounds) are never committed to conversationHistory.
 *
 * @param {string} userInput - The user's input text
 * @param {Array<object>} conversationHistory - The cumulative conversation history array to update upon success
 * @param {object} [options]
 * @param {Function} [options.callApi=callGeminiApi] - Function to call Gemini REST API
 * @param {Function} [options.executeTool=executeToolCall] - Function to execute tool calls
 * @param {Array<object>} [options.declarations=toolDeclarations] - Tool declarations
 * @param {number} [options.maxToolRounds=5] - Maximum allowed tool-calling rounds
 * @param {object} [options.logger=console] - Logger for user-facing terminal output
 * @returns {Promise<{ textResponse: string, turnRounds: number }>}
 */
export async function runConversationTurn(
    userInput,
    conversationHistory,
    {
        callApi = callGeminiApi,
        executeTool = executeToolCall,
        declarations = toolDeclarations,
        maxToolRounds = 5,
        logger = console
    } = {}
) {
    const userTurn = {
        role: "user",
        parts: [{ text: userInput }]
    };

    // Work on isolated active turn history; do not mutate conversationHistory until fully resolved
    const activeTurns = [...conversationHistory, userTurn];

    logger.log("\nGemini is thinking...");

    // 1. Initial call to Gemini with tools
    let modelContent = await callApi(activeTurns, declarations);

    let round = 0;

    // Loop while under the maximum allowed tool rounds
    while (round < maxToolRounds) {
        // Inspect every part of returned model content for functionCall
        const functionCalls = modelContent.parts
            ?.filter(part => part.functionCall)
            .map(part => part.functionCall) || [];

        if (functionCalls.length === 0) {
            // No function calls: normal text response reached
            break;
        }

        round++;
        logger.log(`\n[Function Calling]: Round ${round}/${maxToolRounds} - Model invoked ${functionCalls.length} tool(s):`);
        for (const call of functionCalls) {
            logger.log(`  -> ${call.name}(${JSON.stringify(call.args || {})})` + (call.id ? ` [id: ${call.id}]` : ""));
        }

        // Execute all function calls in parallel for this round
        const functionResponseParts = await Promise.all(
            functionCalls.map(call => executeTool(call))
        );

        // Append the complete original model response content (preserving thought signatures, parts, and IDs)
        activeTurns.push(modelContent);

        // Append matching functionResponse parts as a 'user' turn
        const functionResponseTurn = {
            role: "user",
            parts: functionResponseParts
        };
        activeTurns.push(functionResponseTurn);

        logger.log("\nGemini is processing tool response...");

        // Send updated history back to Gemini
        modelContent = await callApi(activeTurns, declarations);
    }

    // Protection check: inspect if model content STILL contains unresolved function calls
    const pendingCalls = modelContent.parts
        ?.filter(part => part.functionCall)
        .map(part => part.functionCall) || [];

    if (pendingCalls.length > 0) {
        throw new Error(
            `Maximum tool-calling rounds (${maxToolRounds}) exceeded with ${pendingCalls.length} unresolved function call(s): ${pendingCalls.map(c => c.name).join(", ")}`
        );
    }

    // Only commit when all function calls are fully resolved and final response is generated
    activeTurns.push(modelContent);

    const textResponse = modelContent.parts
        ?.filter(part => part.text)
        .map(part => part.text)
        .join("\n")
        .trim();

    logger.log(`\nGemini:\n${textResponse || "(No text content generated)"}\n`);

    // Atomically commit successful turns to conversationHistory
    conversationHistory.length = 0;
    conversationHistory.push(...activeTurns);

    return { textResponse, turnRounds: round };
}

export async function main() {
    const rl = readline.createInterface({ input, output });

    const closePromise = new Promise((resolve) => {
        rl.once("close", () => resolve(null));
    });

    // Handle Ctrl+C gracefully
    rl.on("SIGINT", () => {
        console.log("\n\nExiting chatbot. Goodbye!\n");
        rl.close();
        process.exit(0);
    });

    console.log("=========================================");
    console.log("       Gemini Conversational CLI         ");
    console.log("       (with Function Calling)           ");
    console.log("=========================================");
    console.log(`Model: ${MODEL}`);
    console.log("Available tools: multiply(a, b), multiplyMany(numbers), getPrimeNumbers(start, end)");
    console.log("Chat with Gemini! Type 'exit' to quit.\n");

    // Maintain conversation history across user turns
    const conversationHistory = [];

    try {
        while (true) {
            if (rl.closed) {
                break;
            }

            const userInput = await Promise.race([
                new Promise((resolve) => rl.question("You: ", resolve)),
                closePromise
            ]);

            // If input stream ended (e.g. EOF or closed)
            if (userInput === null) {
                break;
            }

            const trimmedInput = userInput.trim();

            // Check for exit command
            if (trimmedInput.toLowerCase() === "exit") {
                console.log("\nExiting chatbot. Goodbye!\n");
                break;
            }

            // Ignore empty inputs
            if (!trimmedInput) {
                continue;
            }

            try {
                await runConversationTurn(trimmedInput, conversationHistory);
            } catch (error) {
                console.error(`\n[Turn Error]: ${error.message}\n`);
                console.log("Your conversation history has been preserved. Please ask another question or type 'exit' to quit.\n");
            }
        }
    } finally {
        rl.close();
    }
}

// Auto-run if executed directly
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/"))) {
    main();
} else if (process.argv[1] && process.argv[1].endsWith("index.js")) {
    main();
}
