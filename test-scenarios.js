import { multiply, multiplyMany } from "./tools/multiply.js";
import { toolDeclarations } from "./tools/declarations.js";
import { toolRegistry, executeToolCall } from "./tools/registry.js";

async function runTests() {
    console.log("==================================================");
    console.log("       RUNNING FUNCTION CALLING TEST SUITE        ");
    console.log("==================================================\n");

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

    // ----------------------------------------------------
    // Test 1: Tool Declaration Schema Verification
    // ----------------------------------------------------
    const decls = toolDeclarations[0]?.functionDeclarations;
    const declMultiply = decls?.find(d => d.name === "multiply");
    assert("Tool declaration exists and is named 'multiply'", declMultiply !== undefined);
    assert("multiply description is defined", typeof declMultiply?.description === "string");
    assert("multiply parameters type is OBJECT", declMultiply?.parameters?.type === "OBJECT");
    assert("multiply required array includes ['a', 'b']", 
        Array.isArray(declMultiply?.parameters?.required) &&
        declMultiply.parameters.required.includes("a") &&
        declMultiply.parameters.required.includes("b")
    );
    assert("multiply properties include 'a' and 'b' of type NUMBER", 
        declMultiply?.parameters?.properties?.a?.type === "NUMBER" &&
        declMultiply?.parameters?.properties?.b?.type === "NUMBER"
    );

    const declMultiplyMany = decls?.find(d => d.name === "multiplyMany");
    assert("Tool declaration exists and is named 'multiplyMany'", declMultiplyMany !== undefined);
    assert("multiplyMany description is defined", typeof declMultiplyMany?.description === "string");
    assert("multiplyMany parameters type is OBJECT", declMultiplyMany?.parameters?.type === "OBJECT");
    assert("multiplyMany requires ['numbers']", Array.isArray(declMultiplyMany?.parameters?.required) && declMultiplyMany.parameters.required.includes("numbers"));
    assert("multiplyMany properties.numbers is type ARRAY of NUMBER", 
        declMultiplyMany?.parameters?.properties?.numbers?.type === "ARRAY" &&
        declMultiplyMany?.parameters?.properties?.numbers?.items?.type === "NUMBER"
    );

    // ----------------------------------------------------
    // Test 2: Direct Tool Implementation (multiply)
    // ----------------------------------------------------
    assert("multiply(25, 48) === 1200", multiply({ a: 25, b: 48 }) === 1200);
    assert("multiply(125, 32) === 4000", multiply({ a: 125, b: 32 }) === 4000);
    assert("multiply(100, 99) === 9900", multiply({ a: 100, b: 99 }) === 9900);
    assert("multiply(-5, 6) === -30", multiply({ a: -5, b: 6 }) === -30);
    assert("multiply(0.5, 4) === 2", multiply({ a: 0.5, b: 4 }) === 2);

    // ----------------------------------------------------
    // Test 3: Direct Tool Implementation (multiplyMany)
    // ----------------------------------------------------
    assert("multiplyMany([2, 3, 5]) === 30", multiplyMany({ numbers: [2, 3, 5] }) === 30);
    assert("multiplyMany([10, 20, 30]) === 6000", multiplyMany({ numbers: [10, 20, 30] }) === 6000);
    const primes1To50 = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47];
    assert("multiplyMany with all 15 primes calculates 614889782588491400", 
        multiplyMany({ numbers: primes1To50 }) === 614889782588491400
    );

    // ----------------------------------------------------
    // Scenario 5: Invalid Tool Arguments (multiply & multiplyMany)
    // ----------------------------------------------------
    console.log("\n--- Testing Scenario 5: Invalid Tool Arguments ---");
    const invalidArg1 = await executeToolCall({
        name: "multiply",
        args: { a: "twenty-five", b: 48 },
        id: "call_invalid_1"
    });
    assert("Rejects string argument 'a' in multiply", 
        typeof invalidArg1.functionResponse?.response?.error === "string" &&
        invalidArg1.functionResponse?.id === "call_invalid_1"
    );

    const invalidArg2 = await executeToolCall({
        name: "multiply",
        args: { a: NaN, b: 10 },
        id: "call_invalid_2"
    });
    assert("Rejects NaN argument 'a' in multiply", 
        typeof invalidArg2.functionResponse?.response?.error === "string"
    );

    const invalidArg3 = await executeToolCall({
        name: "multiply",
        args: null,
        id: "call_invalid_3"
    });
    assert("Rejects null args object in multiply", 
        typeof invalidArg3.functionResponse?.response?.error === "string"
    );

    const invalidMany1 = await executeToolCall({
        name: "multiplyMany",
        args: { numbers: "not-an-array" },
        id: "call_many_invalid_1"
    });
    assert("Rejects non-array numbers in multiplyMany", 
        typeof invalidMany1.functionResponse?.response?.error === "string"
    );

    const invalidMany2 = await executeToolCall({
        name: "multiplyMany",
        args: { numbers: [] },
        id: "call_many_invalid_2"
    });
    assert("Rejects empty array in multiplyMany", 
        typeof invalidMany2.functionResponse?.response?.error === "string"
    );

    const invalidMany3 = await executeToolCall({
        name: "multiplyMany",
        args: { numbers: [2, "bad", 4] },
        id: "call_many_invalid_3"
    });
    assert("Rejects non-number element inside array in multiplyMany", 
        typeof invalidMany3.functionResponse?.response?.error === "string"
    );

    // ----------------------------------------------------
    // Scenario 6: Unknown Tool Name
    // ----------------------------------------------------
    console.log("\n--- Testing Scenario 6: Unknown Tool Name ---");
    const unknownTool = await executeToolCall({
        name: "untrusted_eval_script",
        args: { code: "console.log('pwned')" },
        id: "call_unknown_1"
    });
    assert("Rejects unknown tool name", 
        typeof unknownTool.functionResponse?.response?.error === "string" &&
        unknownTool.functionResponse.response.error.includes("Unknown tool") &&
        unknownTool.functionResponse.id === "call_unknown_1"
    );

    // ----------------------------------------------------
    // Scenario 8: Multiple Function Calls in Single Response
    // ----------------------------------------------------
    console.log("\n--- Testing Scenario 8: Multiple Function Calls ---");
    const multiCalls = [
        { name: "multiply", args: { a: 25, b: 48 }, id: "call_multi_1" },
        { name: "multiply", args: { a: 125, b: 32 }, id: "call_multi_2" },
        { name: "multiplyMany", args: { numbers: [2, 3, 5, 7] }, id: "call_multi_3" }
    ];

    const multiResponses = await Promise.all(multiCalls.map(c => executeToolCall(c)));
    assert("Processed 3 tool responses", multiResponses.length === 3);
    assert("call_multi_1 result is 1200", multiResponses[0].functionResponse.response.result === 1200 && multiResponses[0].functionResponse.id === "call_multi_1");
    assert("call_multi_2 result is 4000", multiResponses[1].functionResponse.response.result === 4000 && multiResponses[1].functionResponse.id === "call_multi_2");
    assert("call_multi_3 result is 210", multiResponses[2].functionResponse.response.result === 210 && multiResponses[2].functionResponse.id === "call_multi_3");

    console.log("\n==================================================");
    console.log(`TEST RESULTS: ${passed} Passed, ${failed} Failed`);
    console.log("==================================================");

    if (failed > 0) {
        process.exit(1);
    }
}

runTests();
