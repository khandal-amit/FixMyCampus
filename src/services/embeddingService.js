const { pipeline } = require("@huggingface/transformers");

let extractorPromise = null;

const getExtractor = async () => {
    if (!extractorPromise) {
        console.log("Loading embedding model...");
        extractorPromise = pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2");
    }
    return extractorPromise;
};

const generateEmbedding = async (text) => {
    if (!text || typeof text !== "string") throw new Error("Text is required for embedding");

    const extractor = await getExtractor();
    const output = await extractor(text, { pooling: "mean", normalize: true });
    return Array.from(output.data);
};

module.exports = generateEmbedding;
