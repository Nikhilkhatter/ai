import { toolDeclarations } from "./tools/declarations.js";
import { executeToolCall } from "./tools/registry.js";

async function testFullConversationFlow() {
    console.log("==================================================");
    console.log("   TESTING CONVERSATION MANAGER & HISTORY FLOW   ");
    console.log("==================================================\n");

    const conversationHistory = [];

    // Simulated Model Responses
    let turnIndex = 0;
    const mockResponses = [
        // Turn 1: Model calls multiply for "What is 25 multiplied by 48?"
        {
            role: "model",
            parts: [
                {
                    functionCall: {
                        name: "multiply",
                        args: { a: 25, b: 48 },
                        id: "call_turn1"
                    },
                    thought: true,
                    thoughtSignature: "sig_abc123"
                }
            ]
        },
        // Turn 1 (Synthesis): Model responds after receiving tool response
        {
            role: "model",
            parts: [
                { text: "25 multiplied by 48 is 1,200." }
            ]
        },
        // Turn 2: Text only for "Explain JavaScript closures."
        {
            role: "model",
            parts: [
                { text: "A closure in JavaScript is a function that retains access to its lexical scope." }
            ]
        },
        // Turn 3: Multiple function calls in a single response
        {
            role: "model",
            parts: [
                {
                    functionCall: {
                        name: "multiply",
                        args: { a: 10, b: 20 },
                        id: "call_m1"
                    }
                },
                {
                    functionCall: {
                        name: "multiply",
                        args: { a: 30, b: 40 },
                        id: "call_m2"
                    }
                }
            ]
        },
        // Turn 3 (Synthesis):
        {
            role: "model",
            parts: [
                { text: "10 * 20 is 200, and 30 * 40 is 1,200." }
            ]
        }
    ];

    async function mockCallGeminiApi(contents, tools) {
        const response = mockResponses[turnIndex++];
        if (!response) {
            throw new Error("No more mock responses");
        }
        return response;
    }

    async function simulateUserTurn(userInput) {
        console.log(`\nUser: "${userInput}"`);
        const userTurn = {
            role: "user",
            parts: [{ text: userInput }]
        };

        const activeTurns = [...conversationHistory, userTurn];
        let modelContent = await mockCallGeminiApi(activeTurns, toolDeclarations);

        const maxToolRounds = 5;
        let round = 0;

        while (round < maxToolRounds) {
            const functionCalls = modelContent.parts
                ?.filter(part => part.functionCall)
                .map(part => part.functionCall) || [];

            if (functionCalls.length === 0) {
                break;
            }

            round++;
            console.log(`  -> Model requested ${functionCalls.length} tool call(s)`);

            const functionResponseParts = await Promise.all(
                functionCalls.map(call => executeToolCall(call))
            );

            // Append original model response content
            activeTurns.push(modelContent);

            // Append matching function responses
            activeTurns.push({
                role: "user",
                parts: functionResponseParts
            });

            modelContent = await mockCallGeminiApi(activeTurns, toolDeclarations);
        }

        activeTurns.push(modelContent);

        const textResponse = modelContent.parts
            ?.filter(part => part.text)
            .map(part => part.text)
            .join("\n")
            .trim();

        console.log(`Gemini: "${textResponse}"`);

        conversationHistory.length = 0;
        conversationHistory.push(...activeTurns);
    }

    // 1. Math prompt
    await simulateUserTurn("What is 25 multiplied by 48?");
    
    // Check thought signature preserved
    const modelCallTurn = conversationHistory[1];
    if (modelCallTurn.parts[0].thoughtSignature === "sig_abc123") {
        console.log("[VERIFIED] Thought signature preserved in conversation history!");
    } else {
        console.error("[FAILED] Thought signature was lost!");
        process.exit(1);
    }

    // 2. Explanatory prompt (No tools)
    await simulateUserTurn("Explain JavaScript closures.");

    // 3. Multi-tool prompt
    await simulateUserTurn("Multiply 10 by 20 and 30 by 40.");

    console.log("\n==================================================");
    console.log("FINAL CONVERSATION HISTORY STRUCTURE:");
    console.log("==================================================");
    conversationHistory.forEach((turn, idx) => {
        const types = turn.parts.map(p => {
            if (p.text) return `text("${p.text.slice(0, 20)}...")`;
            if (p.functionCall) return `functionCall(${p.functionCall.name}, id=${p.functionCall.id})`;
            if (p.functionResponse) return `functionResponse(${p.functionResponse.name}, id=${p.functionResponse.id})`;
            return "unknown";
        }).join(", ");
        console.log(`[Turn ${idx}] role: '${turn.role}' -> [${types}]`);
    });

    console.log("\nAll conversation flow assertions passed successfully!\n");
}

testFullConversationFlow();
