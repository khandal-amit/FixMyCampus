const isValidObjectId = (id) => /^[0-9a-fA-F]{24}$/.test(String(id || ""));

const cleanString = (value) =>
    typeof value === "string" ? value.trim() : "";

const isValidEmail = (email) =>
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

const isStrongEnoughPassword = (password) =>
    typeof password === "string" && password.length >= 8 && password.length <= 128;

module.exports = {
    isValidObjectId,
    cleanString,
    isValidEmail,
    isStrongEnoughPassword
};
