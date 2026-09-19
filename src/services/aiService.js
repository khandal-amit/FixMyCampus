const categories = {
    electrical: [
        "fan", "light", "bulb", "switch", "socket",
        "electric", "power", "ac", "electricity"
    ],
    plumbing: [
        "pipe", "tap", "water", "leak", "leakage",
        "toilet", "drain", "washroom"
    ],
    cleaning: [
        "garbage", "waste", "dirty", "clean", "dust",
        "trash", "hygiene", "cleaning"
    ],
    internet: [
        "wifi", "internet", "network", "router",
        "connection", "slow internet"
    ],
    furniture: [
        "chair", "desk", "table", "bench", "door",
        "window", "furniture", "broken seat"
    ]
};

const classifyIssue = (title, description) => {
    const text = `${title} ${description}`.toLowerCase();

    let bestCategory = "electrical";
    let bestScore = 0;

    for (const category in categories) {
        const words = categories[category];
        let score = 0;

        for (const word of words) {
            if (text.includes(word)) {
                score++;
            }
        }

        if (score > bestScore) {
            bestScore = score;
            bestCategory = category;
        }
    }

    let priority = "medium";

    if (/danger|fire|shock|sparking|flood|emergency|unsafe|hazard/i.test(text)) {
        priority = "critical";
    } else if (/urgent|completely|stopped|major|severe|not working/i.test(text)) {
        priority = "high";
    } else if (/minor|small|slightly/i.test(text)) {
        priority = "low";
    }

    let confidence = 0.40;

    if (bestScore > 0) {
        confidence = 0.60 + bestScore * 0.10;
        confidence = Math.min(confidence, 0.95);
    }

    return {
        category: bestCategory,
        priority,
        confidence
    };
};

module.exports = classifyIssue;
