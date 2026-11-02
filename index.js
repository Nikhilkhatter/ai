import dotenv from "dotenv";
import readline from "node:readline";
import { stdin as input, stdout as output } from "node:process";

dotenv.config();

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const API_URL =
    `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

/**
 * Sends conversation messages to the Gemini generateContent API.
 * @param {Array<{role: string, parts: Array<{text: string}>}> | string} contents
 * @returns {Promise<string>} Gemini text response
 */
async function generateResponse(contents) {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
        throw new Error("GEMINI_API_KEY is missing. Please set GEMINI_API_KEY in your .env file.");
    }

    const formattedContents = typeof contents === "string"
        ? [{ role: "user", parts: [{ text: contents }] }]
        : contents;

    try {
        const response = await fetch(API_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": apiKey
            },
            body: JSON.stringify({
                contents: formattedContents
            }),
            signal: AbortSignal.timeout(120000)
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                `Gemini API Error (${response.status}): ${data.error?.message || "Unknown error"}`
            );
        }

        const answer = data.candidates
            ?.flatMap(candidate => candidate.content?.parts || [])
            .map(part => part.text || "")
            .filter(Boolean)
            .join("\n");

        if (!answer) {
            const finishReason = data.candidates?.[0]?.finishReason;
            if (finishReason) {
                throw new Error(`Gemini response stopped: ${finishReason}`);
            }
            throw new Error("Gemini returned no text response");
        }

        return answer;

    } catch (error) {
        if (error.name === "TimeoutError" || error.name === "AbortError") {
            throw new Error("Gemini request timed out");
        }

        throw error;
    }
}

/**
 * Helper to prompt the user using Node.js readline with Promise support.
 * Resolves to null if the readline interface or input stream is closed.
 * @param {readline.Interface} rl 
 * @param {string} promptText 
 * @returns {Promise<string | null>}
 */
function askQuestion(rl, promptText) {
    return new Promise((resolve) => {
        if (rl.closed) return resolve(null);
        rl.question(promptText, (answer) => resolve(answer));
    });
}

/**
 * Terminal chatbot CLI loop.
 */
async function main() {
    const rl = readline.createInterface({ input, output });

    // Handle Ctrl+C gracefully
    rl.on("SIGINT", () => {
        console.log("\n\nExiting chatbot. Goodbye!\n");
        rl.close();
        process.exit(0);
    });

    console.log("=========================================");
    console.log("       Gemini Conversational CLI         ");
    console.log("=========================================");
    console.log(`Model: ${MODEL}`);
    console.log("Chat with Gemini! Type 'exit' to quit.\n");

    // Maintain conversation history across user turns
    const conversationHistory = [];

    try {
        while (true) {
            const userInput = await askQuestion(rl, "You: ");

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

            // Structure current user turn for Gemini API
            const userTurn = {
                role: "user",
                parts: [{ text: trimmedInput }]
            };

            // Include cumulative history plus current user question
            const messagesToSend = [...conversationHistory, userTurn];

            try {
                console.log("\nGemini is thinking...");
                const answer = await generateResponse(messagesToSend);
                console.log(`\nGemini:\n${answer}\n`);

                // Append both user and model turns to history only upon success
                conversationHistory.push(userTurn);
                conversationHistory.push({
                    role: "model",
                    parts: [{ text: answer }]
                });
            } catch (error) {
                console.error(`\n[API Error]: ${error.message}\n`);
                console.log("Your conversation history has been preserved. Please ask another question or type 'exit' to quit.\n");
            }
        }
    } finally {
        rl.close();
    }
}

main();
