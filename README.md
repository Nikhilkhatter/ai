# Gemini Conversational CLI with Function Calling

A modern, lightweight terminal chatbot built on Node.js 26 ES Modules that directly integrates with the **Google Gemini REST API (`generateContent`)** with native support for **Function Calling** and multi-turn conversation memory.

---

## Features

- **Native Node.js Stack:** Built with Node.js 26, standard ES Modules (`type: "module"`), native `fetch`, and `readline`. Zero heavy GenAI SDK dependencies.
- **Function Calling via REST API:** Uses standard Gemini OpenAPI 3.0 tool declarations (`tools`, `functionDeclarations`, `functionCall`, `functionResponse`).
- **Modular Tool Architecture:**
  - **Tool Declarations:** JSON Schema specifications describing tools to Gemini.
  - **Functions as Tools:** Pure JavaScript implementations (`multiply`, `multiplyMany`, `getPrimeNumbers`).
  - **Tool Registry:** Whitelist mapping of allowed tools, schema validators, and dispatchers.
  - **Execution Engine:** Safe execution without `eval()` or `new Function()`.
- **Security & Validation:**
  - Strict type and numeric validation (`Number.isFinite`, `Number.isInteger`).
  - Whitelist enforcement (rejects arbitrary or model-hallucinated function names).
  - Returns structured error payloads to Gemini instead of crashing the process.
  - Keeps `GEMINI_API_KEY` private in `.env`.
- **Preserves Model Thought Signatures:** Maintains `candidate.content` intact (including `thought`, `thoughtSignature`, and `id` properties) as required by Gemini's multi-turn protocol.
- **Multiple & Multi-Step Function Calls:** Handles multiple tool calls in a single response turn in parallel via `Promise.all` and supports sequential multi-step tool workflows.
- **Maximum Tool-Round Protection:** Enforces a configurable cap (default: 5 rounds) on consecutive tool invocations per turn. If unresolved calls remain after reaching the limit, it throws an error and aborts without corrupting conversation history.
- **Robust Error Handling:** Resilient against network timeouts, HTTP errors, and malformed inputs while preserving existing conversation history.

---

## Project Structure

```
llm-api-app/
├── index.js                  # Main CLI loop, Gemini REST integration & conversation manager
├── data/
│   └── memories.json         # Persisted JSON storage for user memories (gitignored)
├── memory/
│   ├── categories.js         # Canonical category taxonomy, aliases & normalizer
│   ├── memoryStore.js        # Atomic persistent memory store (CRUD, search, dedup, merge)
│   └── contextBuilder.js     # Dynamic memory search & categorized context builder
├── tools/
│   ├── multiply.js           # Tools: multiply({ a, b }), multiplyMany({ numbers })
│   ├── primeNumbers.js       # Tool: getPrimeNumbers({ start, end })
│   ├── saveMemory.js         # Tool: saveMemory({ text, category, action, targetId, sourceIds })
│   ├── declarations.js       # Tool declarations: OpenAPI 3.0 JSON Schema
│   ├── registry.js           # Trusted tool registry, input validation & safe execution
│   └── index.js              # Barrel export module
├── test-scenarios.js         # Unit test suite covering functional & security scenarios
├── test-conversation-flow.js # Multi-turn flow verification for conversation history
├── test-tool-rounds.js       # Maximum tool-round protection & cycle integrity test suite
├── test-memory-improvements.js # Memory subsystem tests (normalization, dedup, updates, merging)
├── listModels.js             # Utility to inspect available Gemini models
├── package.json              # Project scripts and configuration
└── .env                      # API keys and environment variables
```

---

## Getting Started

### 1. Prerequisites
- **Node.js:** v26+ (recommended) or v18+ with native fetch and ESM support.
- A **Gemini API Key** from [Google AI Studio](https://aistudio.google.com/).

### 2. Environment Configuration
Create or update your `.env` file in the project root:

```env
GEMINI_API_KEY="your-gemini-api-key-here"

# Optional: defaults to gemini-3.5-flash-lite
GEMINI_MODEL="gemini-3.5-flash-lite"

# Optional: maximum tool-calling rounds per turn (defaults to 20)
MAX_TOOL_ROUNDS=20
```

### 3. Installation
Install dependencies (`dotenv`):

```bash
npm install
```

---

## Usage

### Run the Chatbot CLI

```bash
npm start
```
*(or `node index.js`)*

### Interactive Commands
- Type your prompt and press **Enter** to chat.
- Type `exit` to cleanly quit the chatbot.
- Press `Ctrl+C` to terminate the session at any time.

---

## Example Interactions

### 1. Natural Language Conversation (No Tools)
```text
You: Explain JavaScript closures.

Gemini is thinking...

Gemini:
A closure is the combination of a function bundled together with references to its surrounding state (the lexical environment). In JavaScript, closures give an inner function access to an outer function's scope even after the outer function has finished executing.
```

### 2. Single Function Call
```text
You: What is 25 multiplied by 48?

Gemini is thinking...

[Function Calling]: Model invoked 1 tool(s):
  -> multiply({"a":25,"b":48}) [id: call_7a9f2]
[Tool Executed]: multiply({"a":25,"b":48}) => 1200

Gemini is processing tool response...

Gemini:
25 multiplied by 48 is 1,200.
```

### 3. Prime Numbers Range (`getPrimeNumbers`)
```text
You: Find all prime numbers between 10 and 30.

Gemini is thinking...

[Function Calling]: Model invoked 1 tool(s):
  -> getPrimeNumbers({"start":10,"end":30}) [id: call_primes_1]
[Tool Executed]: getPrimeNumbers({"start":10,"end":30}) => [11,13,17,19,23,29]

Gemini is processing tool response...

Gemini:
The prime numbers between 10 and 30 are 11, 13, 17, 19, 23, and 29.
```

### 4. Multiple Function Calls in Parallel
```text
You: Multiply 125 by 32, and also multiply 100 by 99.

Gemini is thinking...

[Function Calling]: Model invoked 2 tool(s):
  -> multiply({"a":125,"b":32}) [id: call_1a]
  -> multiply({"a":100,"b":99}) [id: call_1b]
[Tool Executed]: multiply({"a":125,"b":32}) => 4000
[Tool Executed]: multiply({"a":100,"b":99}) => 9900

Gemini is processing tool response...

Gemini:
125 multiplied by 32 is 4,000, and 100 multiplied by 99 is 9,900.
```

### 5. Multi-Step Chained Tool Execution (`getPrimeNumbers` -> `multiplyMany`)
```text
You: Find prime numbers between 1 and 10 and multiply them together.

Gemini is thinking...

[Function Calling]: Round 1/5 - Model invoked 1 tool(s):
  -> getPrimeNumbers({"start":1,"end":10}) [id: call_p1]
[Tool Executed]: getPrimeNumbers({"start":1,"end":10}) => [2,3,5,7]

Gemini is processing tool response...

[Function Calling]: Round 2/5 - Model invoked 1 tool(s):
  -> multiplyMany({"numbers":[2,3,5,7]}) [id: call_m1]
[Tool Executed]: multiplyMany({"numbers":[2,3,5,7]}) => 210

Gemini is processing tool response...

Gemini:
The prime numbers between 1 and 10 are 2, 3, 5, and 7, and their product is 210.
```

---

## How Function Calling Works (Gemini REST Protocol)

1. **User Prompt:** The client sends the user message along with `toolDeclarations` inside the request body (`tools.functionDeclarations`).
2. **Model Call Decision:** Gemini inspects the prompt. If math or primes are required, it returns a candidate content containing `functionCall: { name: "getPrimeNumbers", args: { start, end }, id: "..." }`.
3. **Execution & Validation:** The client matches `name` against `toolRegistry`, validates the arguments, and executes the JavaScript implementation.
4. **History Update:** 
   - Appends the unmodified model turn (including thoughts and call IDs) to conversation history.
   - Appends a turn with `role: "user"` containing matching `functionResponse` parts:
     ```json
     {
       "role": "user",
       "parts": [
         {
           "functionResponse": {
             "name": "getPrimeNumbers",
             "response": { "result": [2, 3, 5, 7] },
             "id": "call_p1"
           }
         }
       ]
     }
     ```
5. **Final Synthesis:** Sends the updated conversation history back to Gemini, which returns the natural-language answer (or issues another function call).

---

## Running Tests

Run the comprehensive test suite to verify tool execution, schema validations, security boundaries, and multi-turn flow:

```bash
npm test
```

### Test Coverage
- **Tool Schema Validation:** Verifies OpenAPI 3.0 types and properties for `multiply`, `multiplyMany`, and `getPrimeNumbers`.
- **Direct Execution:** Mathematical accuracy of `multiply`, `multiplyMany`, and `getPrimeNumbers`.
- **Invalid Argument Handling:** Rejects non-numeric, `NaN`, non-integer, `start > end`, and malformed payloads.
- **Security Check:** Blocks unknown/untrusted tool names and prevents prototype pollution.
- **Parallel Tool Execution:** Handles multiple tool calls simultaneously.
- **Multi-Step Tool Chaining:** Tests sequential dependencies (e.g. `getPrimeNumbers` feeding `multiplyMany`).
- **Multi-Turn Flow:** Ensures model thought signatures and call IDs are preserved across turns.
- **Max Tool-Round Protection:** Enforces 5-round ceiling, detects pending calls, and prevents history corruption.
- **Failure Isolation:** Verifies API and tool failures abort cleanly without polluting conversation history.

---

## License

ISC
