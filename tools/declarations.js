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
                    "Saves, updates, or merges user facts and preferences in persistent memory. Use 'save' to record new facts, 'update' to correct an existing memory by ID, or 'merge' to combine multiple related memories.",
                parameters: {
                    type: "OBJECT",
                    properties: {
                        text: {
                            type: "STRING",
                            description: "The factual information to remember or the updated/merged text."
                        },
                        category: {
                            type: "STRING",
                            description:
                                "Memory category: preferences, skills, experience, current_learning, projects, or general."
                        },
                        action: {
                            type: "STRING",
                            description: "Operation type: 'save' (default, records new fact), 'update' (modifies targetId), or 'merge' (combines sourceIds into targetId)."
                        },
                        targetId: {
                            type: "STRING",
                            description: "Memory UUID to update or use as merge target (required for 'update' and 'merge')."
                        },
                        sourceIds: {
                            type: "ARRAY",
                            description: "Array of obsolete memory UUIDs to delete after merging into targetId (required for 'merge').",
                            items: {
                                type: "STRING"
                            }
                        }
                    },
                    required: ["text", "category"]
                }
            }
        ]
    }
];
