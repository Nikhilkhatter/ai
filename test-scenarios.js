import { multiply, multiplyMany } from "./tools/multiply.js";
import { getPrimeNumbers } from "./tools/primeNumbers.js";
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

    const declGetPrimeNumbers = decls?.find(d => d.name === "getPrimeNumbers");
    assert("Tool declaration exists and is named 'getPrimeNumbers'", declGetPrimeNumbers !== undefined);
    assert("getPrimeNumbers description is defined", typeof declGetPrimeNumbers?.description === "string");
    assert("getPrimeNumbers parameters type is OBJECT", declGetPrimeNumbers?.parameters?.type === "OBJECT");
    assert("getPrimeNumbers requires ['start', 'end']", 
        Array.isArray(declGetPrimeNumbers?.parameters?.required) &&
        declGetPrimeNumbers.parameters.required.includes("start") &&
        declGetPrimeNumbers.parameters.required.includes("end")
    );
    assert("getPrimeNumbers properties.start and end are type INTEGER",
        declGetPrimeNumbers?.parameters?.properties?.start?.type === "INTEGER" &&
        declGetPrimeNumbers?.parameters?.properties?.end?.type === "INTEGER"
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
    // Test 4: Direct Tool Implementation (getPrimeNumbers)
    // ----------------------------------------------------
    const primes1To10 = getPrimeNumbers({ start: 1, end: 10 });
    assert("getPrimeNumbers(1, 10) returns [2, 3, 5, 7]", 
        JSON.stringify(primes1To10) === JSON.stringify([2, 3, 5, 7])
    );
    const primes10To20 = getPrimeNumbers({ start: 10, end: 20 });
    assert("getPrimeNumbers(10, 20) returns [11, 13, 17, 19]", 
        JSON.stringify(primes10To20) === JSON.stringify([11, 13, 17, 19])
    );
    const primesFound1To50 = getPrimeNumbers({ start: 1, end: 50 });
    assert("getPrimeNumbers(1, 50) returns all 15 primes correctly",
        JSON.stringify(primesFound1To50) === JSON.stringify(primes1To50)
    );
    assert("getPrimeNumbers(-10, 1) returns empty array",
        JSON.stringify(getPrimeNumbers({ start: -10, end: 1 })) === JSON.stringify([])
    );

    // ----------------------------------------------------
    // Scenario 5: Invalid Tool Arguments (multiply, multiplyMany, getPrimeNumbers)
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

    const invalidPrime1 = await executeToolCall({
        name: "getPrimeNumbers",
        args: { start: "one", end: 10 },
        id: "call_prime_invalid_1"
    });
    assert("Rejects string argument 'start' in getPrimeNumbers",
        typeof invalidPrime1.functionResponse?.response?.error === "string" &&
        invalidPrime1.functionResponse?.id === "call_prime_invalid_1"
    );

    const invalidPrime2 = await executeToolCall({
        name: "getPrimeNumbers",
        args: { start: 1.5, end: 10 },
        id: "call_prime_invalid_2"
    });
    assert("Rejects non-integer float argument 'start' in getPrimeNumbers",
        typeof invalidPrime2.functionResponse?.response?.error === "string"
    );

    const invalidPrime3 = await executeToolCall({
        name: "getPrimeNumbers",
        args: { start: 50, end: 10 },
        id: "call_prime_invalid_3"
    });
    assert("Rejects start > end in getPrimeNumbers",
        typeof invalidPrime3.functionResponse?.response?.error === "string" &&
        invalidPrime3.functionResponse.response.error.includes("greater than")
    );

    const invalidPrime4 = await executeToolCall({
        name: "getPrimeNumbers",
        args: { start: 0, end: 200000 },
        id: "call_prime_invalid_4"
    });
    assert("Rejects range exceeding 100000 in getPrimeNumbers",
        typeof invalidPrime4.functionResponse?.response?.error === "string" &&
        invalidPrime4.functionResponse.response.error.includes("cannot exceed")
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
    // Scenario 7: Successful Execution of getPrimeNumbers via executeToolCall
    // ----------------------------------------------------
    console.log("\n--- Testing Scenario 7: Successful getPrimeNumbers Execution ---");
    const primeCall = await executeToolCall({
        name: "getPrimeNumbers",
        args: { start: 1, end: 20 },
        id: "call_prime_exec_1"
    });
    assert("getPrimeNumbers executes and returns correct prime array",
        Array.isArray(primeCall.functionResponse?.response?.result) &&
        JSON.stringify(primeCall.functionResponse.response.result) === JSON.stringify([2, 3, 5, 7, 11, 13, 17, 19]) &&
        primeCall.functionResponse?.id === "call_prime_exec_1"
    );

    // ----------------------------------------------------
    // Scenario 8: Multiple Function Calls in Single Response
    // ----------------------------------------------------
    console.log("\n--- Testing Scenario 8: Multiple Function Calls ---");
    const multiCalls = [
        { name: "multiply", args: { a: 25, b: 48 }, id: "call_multi_1" },
        { name: "multiply", args: { a: 125, b: 32 }, id: "call_multi_2" },
        { name: "multiplyMany", args: { numbers: [2, 3, 5, 7] }, id: "call_multi_3" },
        { name: "getPrimeNumbers", args: { start: 1, end: 10 }, id: "call_multi_4" }
    ];

    const multiResponses = await Promise.all(multiCalls.map(c => executeToolCall(c)));
    assert("Processed 4 tool responses", multiResponses.length === 4);
    assert("call_multi_1 result is 1200", multiResponses[0].functionResponse.response.result === 1200 && multiResponses[0].functionResponse.id === "call_multi_1");
    assert("call_multi_2 result is 4000", multiResponses[1].functionResponse.response.result === 4000 && multiResponses[1].functionResponse.id === "call_multi_2");
    assert("call_multi_3 result is 210", multiResponses[2].functionResponse.response.result === 210 && multiResponses[2].functionResponse.id === "call_multi_3");
    assert("call_multi_4 result is [2, 3, 5, 7]", 
        JSON.stringify(multiResponses[3].functionResponse.response.result) === JSON.stringify([2, 3, 5, 7]) &&
        multiResponses[3].functionResponse.id === "call_multi_4"
    );

    console.log("\n==================================================");
    console.log(`TEST RESULTS: ${passed} Passed, ${failed} Failed`);
    console.log("==================================================");

    if (failed > 0) {
        process.exit(1);
    }
}

runTests();
