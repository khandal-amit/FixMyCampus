const multer = require("multer");
const path = require("path");
const fs = require("fs");

const hasCloudinaryConfig = Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
);

const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

const fileFilter = (req, file, cb) => {
    if (!allowedTypes.includes(file.mimetype)) {
        return cb(new Error("Only JPG, PNG and WEBP images are allowed"));
    }
    cb(null, true);
};

// Cloud mode keeps the file in memory until it is uploaded to Cloudinary.
// Local disk mode remains available for development without Cloudinary credentials.
let storage;

if (hasCloudinaryConfig) {
    storage = multer.memoryStorage();
} else {
    const uploadDir = path.resolve(__dirname, "../../uploads");
    fs.mkdirSync(uploadDir, { recursive: true });

    storage = multer.diskStorage({
        destination: (req, file, cb) => cb(null, uploadDir),
        filename: (req, file, cb) => {
            const extension = path.extname(file.originalname).toLowerCase();
            cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${extension}`);
        }
    });
}

module.exports = multer({
    storage,
    fileFilter,
    limits: { fileSize: 5 * 1024 * 1024 }
});
