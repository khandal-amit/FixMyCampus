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

    // Prioritize immediate threats to personal safety.
    const criticalRiskPattern =
        /fire|electric shock|electrocution|sparking|gas leak|explosion|life[- ]?threatening|emergency/i;

    // High priority includes hazards that can cause slips, falls or injury,
    // as well as serious/ongoing facility failures.
    const highRiskPattern =
        /slip(?:ping)?|trip(?:ping)?|fall(?:ing)? risk|slippery|wet floor|floor is wet|water (?:is )?accumulat(?:ing|ed)|continuous(?:ly)? leak(?:ing)?|overflow(?:ing)?|flood(?:ing)?|unsafe|hazard|urgent|completely stopped|major|severe|not working/i;

    const lowPriorityPattern =
        /minor|small|slightly|cosmetic/i;

    let priority = "medium";

    if (criticalRiskPattern.test(text)) {
        priority = "critical";
    } else if (highRiskPattern.test(text)) {
        priority = "high";
    } else if (lowPriorityPattern.test(text)) {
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
