/**
 * Tool Declarations
 * OpenAPI 3.0-compliant function declarations for the Gemini REST API.
 */

export const toolDeclarations = [
    {
        functionDeclarations: [
            {
                name: "multiply",
                description: "Multiplies two numbers together and returns the product.",
                parameters: {
                    type: "OBJECT",
                    properties: {
                        a: {
                            type: "NUMBER",
                            description: "The first number to multiply."
                        },
                        b: {
                            type: "NUMBER",
                            description: "The second number to multiply."
                        }
                    },
                    required: ["a", "b"]
                }
            },
            {
                name: "multiplyMany",
                description: "Multiplies an array or list of multiple numbers together and returns their product. Use this when multiplying three or more numbers (e.g. all prime numbers, a sequence, or list of values).",
                parameters: {
                    type: "OBJECT",
                    properties: {
                        numbers: {
                            type: "ARRAY",
                            description: "The list or array of numbers to multiply together.",
                            items: {
                                type: "NUMBER"
                            }
                        }
                    },
                    required: ["numbers"]
                }
            },
            {
                name: "getPrimeNumbers",
                description: "Returns all prime numbers between a start and end value, inclusive.",
                parameters: {
                    type: "OBJECT",
                    properties: {
                        start: {
                            type: "INTEGER",
                            description: "The starting integer of the range."
                        },
                        end: {
                            type: "INTEGER",
                            description: "The ending integer of the range."
                        }
                    },
                    required: ["start", "end"]
                }
            },
            {
                name: "saveMemory",
                description:
                    "Saves a user-provided fact or preference to persistent memory. Use only when the user explicitly asks you to remember or save information.",
                parameters: {
                    type: "OBJECT",
                    properties: {
                        text: {
                            type: "STRING",
                            description: "The factual information to remember."
                        },
                        category: {
                            type: "STRING",
                            description:
                                "Memory category: preferences, skills, experience, current_learning, projects, or general."
                        }
                    },
                    required: ["text", "category"]
                }
            }
        ]
    }
];
