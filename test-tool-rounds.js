import { runConversationTurn } from "./index.js";
import { toolDeclarations } from "./tools/declarations.js";
import { executeToolCall } from "./tools/registry.js";

// Silent logger for tests
const silentLogger = {
    log: () => {},
    warn: () => {},
    error: () => {}
};

async function runTestSuite() {
    console.log("================================================================");
    console.log("  RUNNING MAXIMUM TOOL-ROUND & CYCLE INTEGRITY TEST SUITE       ");
    console.log("================================================================\n");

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

    // -------------------------------------------------------------------------
    // Test 1: Normal Single Tool Call
    // -------------------------------------------------------------------------
    console.log("--- Test 1: Normal Single Tool Call ---");
    {
        const conversationHistory = [];
        let apiCallIndex = 0;
        const mockResponses = [
            {
                role: "model",
                parts: [{ functionCall: { name: "multiply", args: { a: 5, b: 4 }, id: "call_t1" } }]
            },
            {
                role: "model",
                parts: [{ text: "5 multiplied by 4 is 20." }]
            }
        ];

        const mockApi = async () => mockResponses[apiCallIndex++];

        const result = await runConversationTurn("What is 5 times 4?", conversationHistory, {
            callApi: mockApi,
            executeTool: executeToolCall,
            declarations: toolDeclarations,
            maxToolRounds: 5,
            logger: silentLogger
        });

        assert("Executed in exactly 1 tool round", result.turnRounds === 1);
        assert("Conversation history committed 4 turns (user, model call, user response, model text)", conversationHistory.length === 4);
        assert("Final model response text matches", result.textResponse === "5 multiplied by 4 is 20.");
    }

    // -------------------------------------------------------------------------
    // Test 2: Multiple Parallel Calls Within One Round
    // -------------------------------------------------------------------------
    console.log("\n--- Test 2: Multiple Parallel Calls Within One Round ---");
    {
        const conversationHistory = [];
        let apiCallIndex = 0;
        const mockResponses = [
            {
                role: "model",
                parts: [
                    { functionCall: { name: "multiply", args: { a: 2, b: 3 }, id: "call_p1" } },
                    { functionCall: { name: "multiply", args: { a: 4, b: 5 }, id: "call_p2" } }
                ]
            },
            {
                role: "model",
                parts: [{ text: "The results are 6 and 20." }]
            }
        ];

        const mockApi = async () => mockResponses[apiCallIndex++];

        const result = await runConversationTurn("Multiply 2 by 3, and 4 by 5", conversationHistory, {
            callApi: mockApi,
            executeTool: executeToolCall,
            declarations: toolDeclarations,
            maxToolRounds: 5,
            logger: silentLogger
        });

        assert("Parallel calls counted as 1 round", result.turnRounds === 1);
        const userRespTurn = conversationHistory[2];
        assert("Single user turn contains 2 functionResponse parts", userRespTurn.parts.length === 2);
        assert("Response 1 has correct ID and result", userRespTurn.parts[0].functionResponse.id === "call_p1" && userRespTurn.parts[0].functionResponse.response.result === 6);
        assert("Response 2 has correct ID and result", userRespTurn.parts[1].functionResponse.id === "call_p2" && userRespTurn.parts[1].functionResponse.response.result === 20);
    }

    // -------------------------------------------------------------------------
    // Test 3: Sequential Calls Across Multiple Rounds (3 rounds)
    // -------------------------------------------------------------------------
    console.log("\n--- Test 3: Sequential Calls Across Multiple Rounds ---");
    {
        const conversationHistory = [];
        let apiCallIndex = 0;
        const mockResponses = [
            // Round 1
            { role: "model", parts: [{ functionCall: { name: "multiply", args: { a: 2, b: 2 }, id: "seq_1" } }] },
            // Round 2
            { role: "model", parts: [{ functionCall: { name: "multiply", args: { a: 4, b: 2 }, id: "seq_2" } }] },
            // Round 3
            { role: "model", parts: [{ functionCall: { name: "multiply", args: { a: 8, b: 2 }, id: "seq_3" } }] },
            // Final text
            { role: "model", parts: [{ text: "Final result is 16." }] }
        ];

        const mockApi = async () => mockResponses[apiCallIndex++];

        const result = await runConversationTurn("Multiply 2 by 2 repeatedly 3 times", conversationHistory, {
            callApi: mockApi,
            executeTool: executeToolCall,
            declarations: toolDeclarations,
            maxToolRounds: 5,
            logger: silentLogger
        });

        assert("Executed in exactly 3 tool rounds", result.turnRounds === 3);
        assert("History has 8 turns (1 user + 3 * (model call + user resp) + 1 model text)", conversationHistory.length === 8);
    }

    // -------------------------------------------------------------------------
    // Test 4: Exactly Five Tool-Calling Rounds
    // -------------------------------------------------------------------------
    console.log("\n--- Test 4: Exactly Five Tool-Calling Rounds ---");
    {
        const conversationHistory = [];
        let apiCallIndex = 0;
        const mockResponses = [
            // Rounds 1-5 tool calls
            { role: "model", parts: [{ functionCall: { name: "multiply", args: { a: 1, b: 2 }, id: "r1" } }] },
            { role: "model", parts: [{ functionCall: { name: "multiply", args: { a: 2, b: 2 }, id: "r2" } }] },
            { role: "model", parts: [{ functionCall: { name: "multiply", args: { a: 4, b: 2 }, id: "r3" } }] },
            { role: "model", parts: [{ functionCall: { name: "multiply", args: { a: 8, b: 2 }, id: "r4" } }] },
            { role: "model", parts: [{ functionCall: { name: "multiply", args: { a: 16, b: 2 }, id: "r5" } }] },
            // Response to round 5: final text
            { role: "model", parts: [{ text: "Done after 5 full rounds. Result is 32." }] }
        ];

        const mockApi = async () => mockResponses[apiCallIndex++];

        const result = await runConversationTurn("Run 5 calculations", conversationHistory, {
            callApi: mockApi,
            executeTool: executeToolCall,
            declarations: toolDeclarations,
            maxToolRounds: 5,
            logger: silentLogger
        });

        assert("Executed exactly 5 tool rounds successfully", result.turnRounds === 5);
        assert("Conversation history committed all 5 cycles + final text", conversationHistory.length === 12);
        assert("Final text correctly received", result.textResponse === "Done after 5 full rounds. Result is 32.");
    }

    // -------------------------------------------------------------------------
    // Test 5: A Sixth Pending Tool-Calling Round (Protection Trigger)
    // -------------------------------------------------------------------------
    console.log("\n--- Test 5: Sixth Pending Tool-Calling Round (Exceeded Limit) ---");
    {
        const initialHistory = [
            { role: "user", parts: [{ text: "Prior question" }] },
            { role: "model", parts: [{ text: "Prior answer" }] }
        ];
        const conversationHistory = [...initialHistory];

        let apiCallIndex = 0;
        const mockResponses = [
            // Rounds 1-5 tool calls
            { role: "model", parts: [{ functionCall: { name: "multiply", args: { a: 1, b: 2 }, id: "r1" } }] },
            { role: "model", parts: [{ functionCall: { name: "multiply", args: { a: 2, b: 2 }, id: "r2" } }] },
            { role: "model", parts: [{ functionCall: { name: "multiply", args: { a: 4, b: 2 }, id: "r3" } }] },
            { role: "model", parts: [{ functionCall: { name: "multiply", args: { a: 8, b: 2 }, id: "r4" } }] },
            { role: "model", parts: [{ functionCall: { name: "multiply", args: { a: 16, b: 2 }, id: "r5" } }] },
            // Response to round 5: Model requests a 6th tool call!
            { role: "model", parts: [{ functionCall: { name: "multiply", args: { a: 32, b: 2 }, id: "r6_unresolved" } }] }
        ];

        const mockApi = async () => mockResponses[apiCallIndex++];

        let caughtError = null;
        try {
            await runConversationTurn("Infinite calculation loop", conversationHistory, {
                callApi: mockApi,
                executeTool: executeToolCall,
                declarations: toolDeclarations,
                maxToolRounds: 5,
                logger: silentLogger
            });
        } catch (err) {
            caughtError = err;
        }

        assert("Throws meaningful error when maximum rounds exceeded with pending calls",
            caughtError !== null && caughtError.message.includes("Maximum tool-calling rounds (5) exceeded")
        );
        assert("Mentions unresolved function name in error message",
            caughtError && caughtError.message.includes("multiply")
        );
        assert("Incomplete turns NOT committed: conversation history unchanged",
            conversationHistory.length === initialHistory.length &&
            conversationHistory[0].parts[0].text === "Prior question" &&
            conversationHistory[1].parts[0].text === "Prior answer"
        );
    }

    // -------------------------------------------------------------------------
    // Test 6: API Failure During a Tool-Calling Cycle
    // -------------------------------------------------------------------------
    console.log("\n--- Test 6: API Failure During Tool-Calling Cycle ---");
    {
        const initialHistory = [
            { role: "user", parts: [{ text: "Hello" }] },
            { role: "model", parts: [{ text: "Hi there!" }] }
        ];
        const conversationHistory = [...initialHistory];

        let apiCallIndex = 0;
        const mockResponses = [
            // Round 1 tool call
            { role: "model", parts: [{ functionCall: { name: "multiply", args: { a: 10, b: 10 }, id: "fail_call" } }] }
        ];

        const mockApi = async () => {
            if (apiCallIndex === 0) {
                apiCallIndex++;
                return mockResponses[0];
            }
            throw new Error("HTTP 503 Service Unavailable");
        };

        let caughtError = null;
        try {
            await runConversationTurn("Multiply 10 by 10", conversationHistory, {
                callApi: mockApi,
                executeTool: executeToolCall,
                declarations: toolDeclarations,
                maxToolRounds: 5,
                logger: silentLogger
            });
        } catch (err) {
            caughtError = err;
        }

        assert("API error is re-thrown", caughtError !== null && caughtError.message.includes("503"));
        assert("Conversation history preserved without partial tool cycle",
            conversationHistory.length === initialHistory.length &&
            conversationHistory[0].parts[0].text === "Hello"
        );
    }

    // -------------------------------------------------------------------------
    // Test 7: Tool Execution Failure During a Multi-Tool Round
    // -------------------------------------------------------------------------
    console.log("\n--- Test 7: Tool Execution Failure During Multi-Tool Round ---");
    {
        const conversationHistory = [];
        let apiCallIndex = 0;
        let receivedToolResponseTurn = null;

        const mockResponses = [
            // Round 1: Model requests 2 calls, one with invalid argument
            {
                role: "model",
                parts: [
                    { functionCall: { name: "multiply", args: { a: 10, b: 2 }, id: "ok_call" } },
                    { functionCall: { name: "multiply", args: { a: "bad_string", b: 2 }, id: "bad_call" } }
                ]
            },
            // Round 1 response
            {
                role: "model",
                parts: [{ text: "10 * 2 is 20, but the second calculation failed due to invalid arguments." }]
            }
        ];

        const mockApi = async (contents) => {
            if (apiCallIndex === 1) {
                // Inspect what was sent to Gemini
                receivedToolResponseTurn = contents[contents.length - 1];
            }
            return mockResponses[apiCallIndex++];
        };

        const result = await runConversationTurn("Multiply 10 by 2, and bad by 2", conversationHistory, {
            callApi: mockApi,
            executeTool: executeToolCall,
            declarations: toolDeclarations,
            maxToolRounds: 5,
            logger: silentLogger
        });

        assert("Completed successfully despite individual tool validation failure", result.turnRounds === 1);
        assert("Received tool response turn has 2 parts", receivedToolResponseTurn?.parts?.length === 2);
        assert("First tool returned result: 20", receivedToolResponseTurn.parts[0].functionResponse.response.result === 20);
        assert("Second tool returned error payload instead of crashing", typeof receivedToolResponseTurn.parts[1].functionResponse.response.error === "string");
        assert("Final text explanation committed to conversation history", conversationHistory.length === 4);
    }

    // -------------------------------------------------------------------------
    // Test 8: Primes from 1 to 50 Multiplication (15 primes, 14 rounds)
    // -------------------------------------------------------------------------
    console.log("\n--- Test 8: 15 Primes Multiplication (14 Rounds) with Default Limit 20 ---");
    {
        const conversationHistory = [];
        const primes = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47];
        let currentProduct = primes[0];
        const mockResponses = [];

        // Build 14 sequential tool calls
        for (let i = 1; i < primes.length; i++) {
            mockResponses.push({
                role: "model",
                parts: [{
                    functionCall: {
                        name: "multiply",
                        args: { a: currentProduct, b: primes[i] },
                        id: `prime_step_${i}`
                    }
                }]
            });
            currentProduct *= primes[i];
        }

        // Final response
        mockResponses.push({
            role: "model",
            parts: [{ text: `The product of all prime numbers from 1 to 50 is ${currentProduct}.` }]
        });

        let apiCallIndex = 0;
        const mockApi = async () => mockResponses[apiCallIndex++];

        const result = await runConversationTurn("Multiply all prime numbers from 1 to 50", conversationHistory, {
            callApi: mockApi,
            executeTool: executeToolCall,
            declarations: toolDeclarations,
            maxToolRounds: 20,
            logger: silentLogger
        });

        assert("Completed all 14 sequential multiplication rounds", result.turnRounds === 14);
        assert("History contains 30 turns (1 user + 14 * 2 + 1 final model)", conversationHistory.length === 30);
        assert("Final response contains correct product", result.textResponse.includes("614889782588491400"));
    }

    // -------------------------------------------------------------------------
    // Test 9: 15 Primes Multiplication Resolved in 1 Round using multiplyMany
    // -------------------------------------------------------------------------
    console.log("\n--- Test 9: 15 Primes Multiplication in Exactly 1 Round via multiplyMany ---");
    {
        const conversationHistory = [];
        const primes = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47];

        let apiCallIndex = 0;
        const mockResponses = [
            // Round 1: Model calls multiplyMany with all 15 primes in a single call!
            {
                role: "model",
                parts: [{
                    functionCall: {
                        name: "multiplyMany",
                        args: { numbers: primes },
                        id: "call_primes_all"
                    }
                }]
            },
            // Response to Round 1: Final text synthesis
            {
                role: "model",
                parts: [{ text: "The product of all prime numbers from 1 to 50 is 614,889,782,588,491,400." }]
            }
        ];

        let sentToolTurn = null;
        const mockApi = async (contents) => {
            if (apiCallIndex === 1) {
                sentToolTurn = contents[contents.length - 1];
            }
            return mockResponses[apiCallIndex++];
        };

        const result = await runConversationTurn("Multiply all prime numbers from 1 to 50 and give output", conversationHistory, {
            callApi: mockApi,
            executeTool: executeToolCall,
            declarations: toolDeclarations,
            maxToolRounds: 5, // Works even with strict 5-round ceiling!
            logger: silentLogger
        });

        assert("Completed in exactly 1 tool round", result.turnRounds === 1);
        assert("History contains only 4 turns (1 user, 1 model call, 1 tool response, 1 final model)", conversationHistory.length === 4);
        assert("Tool response returned exact mathematical product", sentToolTurn?.parts?.[0]?.functionResponse?.response?.result === 614889782588491400);
        assert("Final text correctly mentions the product", result.textResponse.includes("614,889,782,588,491,400"));
    }

    // -------------------------------------------------------------------------
    // Test 10: Multi-step Chaining: getPrimeNumbers followed by multiplyMany
    // -------------------------------------------------------------------------
    console.log("\n--- Test 10: Multi-step Chaining (getPrimeNumbers -> multiplyMany) ---");
    {
        const conversationHistory = [];
        let apiCallIndex = 0;
        const mockResponses = [
            // Round 1: Model calls getPrimeNumbers
            {
                role: "model",
                parts: [{
                    functionCall: {
                        name: "getPrimeNumbers",
                        args: { start: 1, end: 10 },
                        id: "call_prime_step1"
                    }
                }]
            },
            // Round 2: Model calls multiplyMany with primes found
            {
                role: "model",
                parts: [{
                    functionCall: {
                        name: "multiplyMany",
                        args: { numbers: [2, 3, 5, 7] },
                        id: "call_mult_step2"
                    }
                }]
            },
            // Final text synthesis
            {
                role: "model",
                parts: [{ text: "The prime numbers between 1 and 10 are 2, 3, 5, and 7, and their product is 210." }]
            }
        ];

        const mockApi = async () => mockResponses[apiCallIndex++];

        const result = await runConversationTurn("Find prime numbers between 1 and 10 and multiply them.", conversationHistory, {
            callApi: mockApi,
            executeTool: executeToolCall,
            declarations: toolDeclarations,
            maxToolRounds: 5,
            logger: silentLogger
        });

        assert("Executed in exactly 2 tool rounds", result.turnRounds === 2);
        assert("Conversation history committed all 6 turns", conversationHistory.length === 6);
        assert("Final text contains product 210", result.textResponse.includes("210"));
    }

    console.log("\n================================================================");
    console.log(`TEST RESULTS: ${passed} Passed, ${failed} Failed`);
    console.log("================================================================\n");

    if (failed > 0) {
        process.exit(1);
    }
}

runTestSuite();
