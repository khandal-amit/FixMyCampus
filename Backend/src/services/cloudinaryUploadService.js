const crypto = require("crypto");

const uploadIssueImage = async (file) => {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;

    if (!cloudName || !apiKey || !apiSecret) {
        throw new Error("Cloudinary is not configured");
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = "fixmycampus/issues";
    const signatureBase = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
    const signature = crypto
        .createHash("sha1")
        .update(signatureBase)
        .digest("hex");

    const form = new FormData();
    form.append("file", new Blob([file.buffer], { type: file.mimetype }), file.originalname);
    form.append("api_key", apiKey);
    form.append("timestamp", String(timestamp));
    form.append("folder", folder);
    form.append("signature", signature);

    const response = await fetch(
        `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
        { method: "POST", body: form }
    );

    const result = await response.json();

    if (!response.ok || !result.secure_url) {
        const message = result.error?.message || "Cloud image upload failed";
        throw new Error(message);
    }

    return result.secure_url;
};

module.exports = uploadIssueImage;
