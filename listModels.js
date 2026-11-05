import dotenv from "dotenv";

dotenv.config();

const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) {
    console.error("Error: GEMINI_API_KEY is missing from your .env file.");
    process.exit(1);
}

const API_URL = "https://generativelanguage.googleapis.com/v1beta/models";

async function listModels() {
    try {
        console.log("Fetching available Gemini models...\n");

        const response = await fetch(API_URL, {
            method: "GET",
            headers: {
                "x-goog-api-key": apiKey
            }
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(
                `Gemini API Error (${response.status}): ${errorData.error?.message || response.statusText}`
            );
        }

        const data = await response.json();
        const models = data.models || [];

        // Filter models supporting 'generateContent' (chat, prompts, function calling)
        const contentModels = models.filter(m =>
            m.supportedGenerationMethods?.includes("generateContent")
        );

        console.log(`Found ${contentModels.length} models supporting 'generateContent':\n`);
        console.log(
            "Model Identifier (for .env)".padEnd(38) +
            "Display Name".padEnd(32) +
            "Input Limit"
        );
        console.log("-".repeat(85));

        for (const model of contentModels) {
            // Strip 'models/' prefix to show exact string needed for GEMINI_MODEL
            const modelId = model.name.replace(/^models\//, "");
            const displayName = model.displayName || "-";
            const inputLimit = model.inputTokenLimit
                ? `${model.inputTokenLimit.toLocaleString()} tokens`
                : "-";

            console.log(
                modelId.padEnd(38) +
                displayName.padEnd(32) +
                inputLimit
            );
        }

        console.log("\nTo switch to a different model, set it in your .env file, for example:");
        console.log("  GEMINI_MODEL=gemini-2.5-flash");

    } catch (error) {
        console.error("Failed to fetch models:", error.message);
    }
}

listModels();

