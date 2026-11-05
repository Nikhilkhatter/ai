import dotenv from "dotenv";
import readline from "node:readline";
import { stdin as input, stdout as output } from "node:process";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

// Import modular tool components
import { toolDeclarations } from "./tools/declarations.js";
import {
    multiply,
    multiplyMany
} from "./tools/multiply.js";
import { getPrimeNumbers } from "./tools/primeNumbers.js";
import {
    toolRegistry,
    executeToolCall
} from "./tools/registry.js";

// Import memory components
import { buildContext } from "./memory/contextBuilder.js";

// Re-export for external consumers or tests
export {
    toolDeclarations,
    multiply,
    multiplyMany,
    getPrimeNumbers,
    toolRegistry,
    executeToolCall
};

dotenv.config();

const MODEL = process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";

const API_URL =
    `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;


// ============================================================================
// Gemini API Integration
// ============================================================================

/**
 * Sends conversation messages, tool declarations and system instructions
 * to the Gemini REST API.
 *
 * @param {Array<object>} contents
 * @param {Array<object>} [tools]
 * @param {string|null} [systemInstruction]
 * @returns {Promise<object>}
 */
export async function callGeminiApi(
    contents,
    tools = null,
    systemInstruction = null
) {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
        throw new Error(
            "GEMINI_API_KEY is missing. Please set GEMINI_API_KEY in your .env file."
        );
    }

    const payload = {
        contents
    };

    if (systemInstruction) {
        payload.systemInstruction = {
            parts: [{ text: systemInstruction }]
        };
    }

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
                `Gemini API Error (${response.status}): ${data.error?.message || "Unknown error"
                }`
            );
        }

        const candidate = data.candidates?.[0];

        if (!candidate || !candidate.content) {
            const finishReason = candidate?.finishReason;

            if (finishReason) {
                throw new Error(
                    `Gemini response stopped: ${finishReason}`
                );
            }

            throw new Error(
                "Gemini returned no content or candidates."
            );
        }

        // Preserve the original content, parts and thought signatures.
        return candidate.content;

    } catch (error) {
        if (
            error.name === "TimeoutError" ||
            error.name === "AbortError"
        ) {
            throw new Error("Gemini request timed out");
        }

        throw error;
    }
}


// Backward-compatible alias
export const generateResponse = callGeminiApi;


// ============================================================================
// Agent Loop + Memory Integration
// ============================================================================

/**
 * Executes one complete conversational agent turn.
 *
 * Flow:
 * 1. Retrieve relevant memories.
 * 2. Build Gemini context.
 * 3. Send user message and memory context to Gemini.
 * 4. Execute requested tools.
 * 5. Continue tool-calling rounds when needed.
 * 6. Generate final response.
 * 7. Commit successful conversation history.
 *
 * Incomplete turns are not committed to conversationHistory.
 *
 * @param {string} userInput
 * @param {Array<object>} conversationHistory
 * @param {object} options
 * @returns {Promise<{textResponse: string, turnRounds: number}>}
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
    const trimmedInput = userInput?.trim();

    if (!trimmedInput) {
        throw new Error("User input must not be empty.");
    }

    if (!Array.isArray(conversationHistory)) {
        throw new Error("Conversation history must be an array.");
    }

    // ------------------------------------------------------------------------
    // 1. Retrieve memories and build context for this user turn.
    // ------------------------------------------------------------------------

    const context = await buildContext(
        trimmedInput,
        conversationHistory
    );

    // Work on isolated history.
    // Do not mutate the original history until the turn succeeds.
    const activeTurns = [...context.contents];

    // Store the same system instruction for every API call in this turn.
    const systemInstruction = context.systemInstruction;

    logger.log("\nBuilding agent context with relevant memories...");

    // ------------------------------------------------------------------------
    // 2. Initial Gemini request with memory context.
    // ------------------------------------------------------------------------

    logger.log("\nGemini is thinking...");

    let modelContent = await callApi(
        activeTurns,
        declarations,
        systemInstruction
    );

    let round = 0;
    let memorySaveCallCount = 0;

    // ------------------------------------------------------------------------
    // 3. Agent loop: execute tools until Gemini returns a final response.
    // ------------------------------------------------------------------------

    while (round < maxToolRounds) {

        const functionCalls = modelContent.parts
            ?.filter(part => part.functionCall)
            .map(part => part.functionCall) || [];

        // No more tool calls: Gemini has finished its tool requests.
        if (functionCalls.length === 0) {
            break;
        }

        // Enforce one memory save across the entire user turn.
        const memorySaveCalls = functionCalls.filter(
            call => call.name === "saveMemory"
        );

        memorySaveCallCount += memorySaveCalls.length;

        if (memorySaveCallCount > 1) {
            throw new Error(
                "Only one memory save is allowed per user request."
            );
        }

        round++;

        logger.log(
            `\n[Function Calling]: Round ${round}/${maxToolRounds} - Model invoked ${functionCalls.length} tool(s):`
        );

        for (const call of functionCalls) {
            logger.log(
                `  -> ${call.name}(${JSON.stringify(call.args || {})})` +
                (call.id ? ` [id: ${call.id}]` : "")
            );
        }

        // --------------------------------------------------------------------
        // 4. Execute independent tool calls in parallel.
        // --------------------------------------------------------------------

        const functionResponseParts = await Promise.all(
            functionCalls.map(call => executeTool(call))
        );

        // Preserve the original model response.
        activeTurns.push(modelContent);

        // Append tool results as a user function-response turn.
        const functionResponseTurn = {
            role: "user",
            parts: functionResponseParts
        };

        activeTurns.push(functionResponseTurn);

        logger.log("\nGemini is processing tool response...");

        // --------------------------------------------------------------------
        // 5. Send updated conversation and the SAME memory context to Gemini.
        // --------------------------------------------------------------------

        modelContent = await callApi(
            activeTurns,
            declarations,
            systemInstruction
        );
    }

    // ------------------------------------------------------------------------
    // 6. Protect against unresolved function calls.
    // ------------------------------------------------------------------------

    const pendingCalls = modelContent.parts
        ?.filter(part => part.functionCall)
        .map(part => part.functionCall) || [];

    if (pendingCalls.length > 0) {
        throw new Error(
            `Maximum tool-calling rounds (${maxToolRounds}) exceeded with ` +
            `${pendingCalls.length} unresolved function call(s): ` +
            `${pendingCalls.map(call => call.name).join(", ")}`
        );
    }

    // ------------------------------------------------------------------------
    // 7. Extract final response.
    // ------------------------------------------------------------------------

    activeTurns.push(modelContent);

    const textResponse = modelContent.parts
        ?.filter(part => part.text)
        .map(part => part.text)
        .join("\n")
        .trim();

    logger.log(
        `\nGemini:\n${textResponse || "(No text content generated)"}\n`
    );

    // ------------------------------------------------------------------------
    // 8. Commit successful conversation history.
    // ------------------------------------------------------------------------

    conversationHistory.length = 0;
    conversationHistory.push(...activeTurns);

    return {
        textResponse,
        turnRounds: round
    };
}


// ============================================================================
// CLI Application
// ============================================================================

export async function main() {
    const rl = readline.createInterface({
        input,
        output
    });

    const closePromise = new Promise(resolve => {
        rl.once("close", () => resolve(null));
    });

    // Handle Ctrl+C gracefully.
    rl.on("SIGINT", () => {
        console.log("\n\nExiting chatbot. Goodbye!\n");
        rl.close();
    });

    console.log("=========================================");
    console.log("       Gemini Conversational CLI         ");
    console.log("       (Memory + Function Calling)       ");
    console.log("=========================================");

    console.log(`Model: ${MODEL}`);

    console.log(
        "Available tools: multiply, multiplyMany, getPrimeNumbers"
    );

    console.log("Persistent memory: Enabled");

    console.log("Chat with Gemini! Type 'exit' to quit.\n");

    // Maintain conversation history across user turns.
    const conversationHistory = [];

    try {
        while (true) {

            if (rl.closed) {
                break;
            }

            const userInput = await Promise.race([
                new Promise(resolve => {
                    rl.question("You: ", resolve);
                }),
                closePromise
            ]);

            if (userInput === null) {
                break;
            }

            const trimmedInput = userInput.trim();

            if (trimmedInput.toLowerCase() === "exit") {
                console.log("\nExiting chatbot. Goodbye!\n");
                break;
            }

            if (!trimmedInput) {
                continue;
            }

            try {
                await runConversationTurn(
                    trimmedInput,
                    conversationHistory
                );

            } catch (error) {
                console.error(
                    `\n[Turn Error]: ${error.message}\n`
                );

                console.log(
                    "Your conversation history has been preserved. " +
                    "Please ask another question or type 'exit' to quit.\n"
                );
            }
        }

    } finally {
        rl.close();
    }
}


// ============================================================================
// Execute CLI only when this file is run directly.
// ============================================================================

const isMainModule =
    process.argv[1] &&
    import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isMainModule) {
    main().catch(error => {
        console.error("\n[Fatal Application Error]:", error);
        process.exitCode = 1;
    });
}
