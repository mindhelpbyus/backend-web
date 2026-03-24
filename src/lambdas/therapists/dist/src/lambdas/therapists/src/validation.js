"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateCreateRequest = validateCreateRequest;
exports.validateUpdateRequest = validateUpdateRequest;
function validateCreateRequest(data) {
    const errors = [];
    // email is required
    if (!data.email || typeof data.email !== 'string' || data.email.trim().length === 0) {
        errors.push("Email is required");
    }
    // Optional field validation — only validate format/range if provided
    if (data.name !== undefined && data.name !== null) {
        if (typeof data.name !== 'string' || data.name.trim().length < 2) {
            errors.push("Name must be at least 2 characters long");
        }
    }
    if (data.title !== undefined && data.title !== null) {
        if (typeof data.title !== 'string' || data.title.trim().length < 2) {
            errors.push("Title must be at least 2 characters long");
        }
    }
    if (data.location !== undefined && data.location !== null) {
        if (typeof data.location !== 'string' || data.location.trim().length < 2) {
            errors.push("Location must be at least 2 characters long");
        }
    }
    if (data.imagePath !== undefined && data.imagePath !== null) {
        if (typeof data.imagePath !== 'string' || data.imagePath.trim().length === 0) {
            errors.push("Image path must be a non-empty string");
        }
    }
    if (data.rating !== undefined && data.rating !== null) {
        if (typeof data.rating !== 'number' || data.rating < 0 || data.rating > 5) {
            errors.push("Rating must be a number between 0 and 5");
        }
    }
    if (data.yearsExperience !== undefined && data.yearsExperience !== null) {
        if (typeof data.yearsExperience !== 'number' || data.yearsExperience < 0 || data.yearsExperience > 50) {
            errors.push("Years of experience must be a number between 0 and 50");
        }
    }
    if (data.gender !== undefined && data.gender !== null) {
        const validGenders = ['Male', 'Female', 'Other', 'Prefer not to say'];
        if (typeof data.gender !== 'string' || !validGenders.includes(data.gender)) {
            errors.push("Gender must be one of: Male, Female, Other, Prefer not to say");
        }
    }
    if (data.language !== undefined && data.language !== null) {
        if (!Array.isArray(data.language) || data.language.length === 0) {
            errors.push("Language must be a non-empty array");
        }
        else {
            const validLanguages = ['English', 'Spanish', 'French', 'German', 'Italian', 'Portuguese', 'Chinese', 'Japanese', 'Korean', 'Arabic', 'Hindi', 'Russian'];
            for (const lang of data.language) {
                if (typeof lang !== 'string' || lang.trim().length === 0) {
                    errors.push("All language entries must be non-empty strings");
                    break;
                }
                if (!validLanguages.includes(lang)) {
                    errors.push(`Invalid language: ${lang}. Valid languages are: ${validLanguages.join(', ')}`);
                    break;
                }
            }
        }
    }
    return errors;
}
function validateUpdateRequest(data) {
    const errors = [];
    if (data.name !== undefined) {
        if (typeof data.name !== 'string' || data.name.trim().length < 2) {
            errors.push("Name must be at least 2 characters long");
        }
    }
    if (data.title !== undefined) {
        if (typeof data.title !== 'string' || data.title.trim().length < 2) {
            errors.push("Title must be at least 2 characters long");
        }
    }
    if (data.location !== undefined) {
        if (typeof data.location !== 'string' || data.location.trim().length < 2) {
            errors.push("Location must be at least 2 characters long");
        }
    }
    if (data.rating !== undefined) {
        if (typeof data.rating !== 'number' || data.rating < 0 || data.rating > 5) {
            errors.push("Rating must be a number between 0 and 5");
        }
    }
    if (data.yearsExperience !== undefined) {
        if (typeof data.yearsExperience !== 'number' || data.yearsExperience < 0 || data.yearsExperience > 50) {
            errors.push("Years of experience must be a number between 0 and 50");
        }
    }
    if (data.imagePath !== undefined) {
        if (typeof data.imagePath !== 'string' || data.imagePath.trim().length === 0) {
            errors.push("Image path cannot be empty");
        }
    }
    if (data.isActive !== undefined) {
        if (typeof data.isActive !== 'boolean') {
            errors.push("isActive must be a boolean value");
        }
    }
    if (data.gender !== undefined) {
        if (typeof data.gender !== 'string' || data.gender.trim().length === 0) {
            errors.push("Gender must be a non-empty string");
        }
        else {
            const validGenders = ['Male', 'Female', 'Other', 'Prefer not to say'];
            if (!validGenders.includes(data.gender)) {
                errors.push("Gender must be one of: Male, Female, Other, Prefer not to say");
            }
        }
    }
    if (data.language !== undefined) {
        if (!Array.isArray(data.language) || data.language.length === 0) {
            errors.push("Language must be a non-empty array");
        }
        else {
            const validLanguages = ['English', 'Spanish', 'French', 'German', 'Italian', 'Portuguese', 'Chinese', 'Japanese', 'Korean', 'Arabic', 'Hindi', 'Russian'];
            for (const lang of data.language) {
                if (typeof lang !== 'string' || lang.trim().length === 0) {
                    errors.push("All language entries must be non-empty strings");
                    break;
                }
                if (!validLanguages.includes(lang)) {
                    errors.push(`Invalid language: ${lang}. Valid languages are: ${validLanguages.join(', ')}`);
                    break;
                }
            }
        }
    }
    return errors;
}
//# sourceMappingURL=validation.js.map