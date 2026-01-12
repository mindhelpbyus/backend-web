"use strict";
/**
 * @deprecated Use shared configuration service instead
 * This file is kept for backward compatibility but should not be used in new code.
 * Import from '../../../shared/config' instead.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.getConfig = exports.getTableName = exports.getDynamoDBClient = void 0;
var config_1 = require("../../../shared/config");
Object.defineProperty(exports, "getDynamoDBClient", { enumerable: true, get: function () { return config_1.getDynamoDBClient; } });
Object.defineProperty(exports, "getTableName", { enumerable: true, get: function () { return config_1.getTableName; } });
Object.defineProperty(exports, "getConfig", { enumerable: true, get: function () { return config_1.getConfig; } });
//# sourceMappingURL=config.js.map