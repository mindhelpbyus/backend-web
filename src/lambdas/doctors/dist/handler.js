/******/ (() => { // webpackBootstrap
/******/ 	"use strict";
/******/ 	var __webpack_modules__ = ({

/***/ 197:
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

// ESM COMPAT FLAG
__webpack_require__.r(__webpack_exports__);

// EXPORTS
__webpack_require__.d(__webpack_exports__, {
  NIL: () => (/* reexport */ nil),
  parse: () => (/* reexport */ esm_node_parse),
  stringify: () => (/* reexport */ esm_node_stringify),
  v1: () => (/* reexport */ esm_node_v1),
  v3: () => (/* reexport */ esm_node_v3),
  v4: () => (/* reexport */ esm_node_v4),
  v5: () => (/* reexport */ esm_node_v5),
  validate: () => (/* reexport */ esm_node_validate),
  version: () => (/* reexport */ esm_node_version)
});

;// external "crypto"
const external_crypto_namespaceObject = require("crypto");
var external_crypto_default = /*#__PURE__*/__webpack_require__.n(external_crypto_namespaceObject);
;// ../../../node_modules/uuid/dist/esm-node/rng.js

const rnds8Pool = new Uint8Array(256); // # of random values to pre-allocate

let poolPtr = rnds8Pool.length;
function rng() {
  if (poolPtr > rnds8Pool.length - 16) {
    external_crypto_default().randomFillSync(rnds8Pool);
    poolPtr = 0;
  }

  return rnds8Pool.slice(poolPtr, poolPtr += 16);
}
;// ../../../node_modules/uuid/dist/esm-node/regex.js
/* harmony default export */ const regex = (/^(?:[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}|00000000-0000-0000-0000-000000000000)$/i);
;// ../../../node_modules/uuid/dist/esm-node/validate.js


function validate(uuid) {
  return typeof uuid === 'string' && regex.test(uuid);
}

/* harmony default export */ const esm_node_validate = (validate);
;// ../../../node_modules/uuid/dist/esm-node/stringify.js

/**
 * Convert array of 16 byte values to UUID string format of the form:
 * XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX
 */

const byteToHex = [];

for (let i = 0; i < 256; ++i) {
  byteToHex.push((i + 0x100).toString(16).slice(1));
}

function unsafeStringify(arr, offset = 0) {
  // Note: Be careful editing this code!  It's been tuned for performance
  // and works in ways you may not expect. See https://github.com/uuidjs/uuid/pull/434
  return byteToHex[arr[offset + 0]] + byteToHex[arr[offset + 1]] + byteToHex[arr[offset + 2]] + byteToHex[arr[offset + 3]] + '-' + byteToHex[arr[offset + 4]] + byteToHex[arr[offset + 5]] + '-' + byteToHex[arr[offset + 6]] + byteToHex[arr[offset + 7]] + '-' + byteToHex[arr[offset + 8]] + byteToHex[arr[offset + 9]] + '-' + byteToHex[arr[offset + 10]] + byteToHex[arr[offset + 11]] + byteToHex[arr[offset + 12]] + byteToHex[arr[offset + 13]] + byteToHex[arr[offset + 14]] + byteToHex[arr[offset + 15]];
}

function stringify(arr, offset = 0) {
  const uuid = unsafeStringify(arr, offset); // Consistency check for valid UUID.  If this throws, it's likely due to one
  // of the following:
  // - One or more input array values don't map to a hex octet (leading to
  // "undefined" in the uuid)
  // - Invalid input values for the RFC `version` or `variant` fields

  if (!esm_node_validate(uuid)) {
    throw TypeError('Stringified UUID is invalid');
  }

  return uuid;
}

/* harmony default export */ const esm_node_stringify = (stringify);
;// ../../../node_modules/uuid/dist/esm-node/v1.js

 // **`v1()` - Generate time-based UUID**
//
// Inspired by https://github.com/LiosK/UUID.js
// and http://docs.python.org/library/uuid.html

let _nodeId;

let _clockseq; // Previous uuid creation time


let _lastMSecs = 0;
let _lastNSecs = 0; // See https://github.com/uuidjs/uuid for API details

function v1(options, buf, offset) {
  let i = buf && offset || 0;
  const b = buf || new Array(16);
  options = options || {};
  let node = options.node || _nodeId;
  let clockseq = options.clockseq !== undefined ? options.clockseq : _clockseq; // node and clockseq need to be initialized to random values if they're not
  // specified.  We do this lazily to minimize issues related to insufficient
  // system entropy.  See #189

  if (node == null || clockseq == null) {
    const seedBytes = options.random || (options.rng || rng)();

    if (node == null) {
      // Per 4.5, create and 48-bit node id, (47 random bits + multicast bit = 1)
      node = _nodeId = [seedBytes[0] | 0x01, seedBytes[1], seedBytes[2], seedBytes[3], seedBytes[4], seedBytes[5]];
    }

    if (clockseq == null) {
      // Per 4.2.2, randomize (14 bit) clockseq
      clockseq = _clockseq = (seedBytes[6] << 8 | seedBytes[7]) & 0x3fff;
    }
  } // UUID timestamps are 100 nano-second units since the Gregorian epoch,
  // (1582-10-15 00:00).  JSNumbers aren't precise enough for this, so
  // time is handled internally as 'msecs' (integer milliseconds) and 'nsecs'
  // (100-nanoseconds offset from msecs) since unix epoch, 1970-01-01 00:00.


  let msecs = options.msecs !== undefined ? options.msecs : Date.now(); // Per 4.2.1.2, use count of uuid's generated during the current clock
  // cycle to simulate higher resolution clock

  let nsecs = options.nsecs !== undefined ? options.nsecs : _lastNSecs + 1; // Time since last uuid creation (in msecs)

  const dt = msecs - _lastMSecs + (nsecs - _lastNSecs) / 10000; // Per 4.2.1.2, Bump clockseq on clock regression

  if (dt < 0 && options.clockseq === undefined) {
    clockseq = clockseq + 1 & 0x3fff;
  } // Reset nsecs if clock regresses (new clockseq) or we've moved onto a new
  // time interval


  if ((dt < 0 || msecs > _lastMSecs) && options.nsecs === undefined) {
    nsecs = 0;
  } // Per 4.2.1.2 Throw error if too many uuids are requested


  if (nsecs >= 10000) {
    throw new Error("uuid.v1(): Can't create more than 10M uuids/sec");
  }

  _lastMSecs = msecs;
  _lastNSecs = nsecs;
  _clockseq = clockseq; // Per 4.1.4 - Convert from unix epoch to Gregorian epoch

  msecs += 12219292800000; // `time_low`

  const tl = ((msecs & 0xfffffff) * 10000 + nsecs) % 0x100000000;
  b[i++] = tl >>> 24 & 0xff;
  b[i++] = tl >>> 16 & 0xff;
  b[i++] = tl >>> 8 & 0xff;
  b[i++] = tl & 0xff; // `time_mid`

  const tmh = msecs / 0x100000000 * 10000 & 0xfffffff;
  b[i++] = tmh >>> 8 & 0xff;
  b[i++] = tmh & 0xff; // `time_high_and_version`

  b[i++] = tmh >>> 24 & 0xf | 0x10; // include version

  b[i++] = tmh >>> 16 & 0xff; // `clock_seq_hi_and_reserved` (Per 4.2.2 - include variant)

  b[i++] = clockseq >>> 8 | 0x80; // `clock_seq_low`

  b[i++] = clockseq & 0xff; // `node`

  for (let n = 0; n < 6; ++n) {
    b[i + n] = node[n];
  }

  return buf || unsafeStringify(b);
}

/* harmony default export */ const esm_node_v1 = (v1);
;// ../../../node_modules/uuid/dist/esm-node/parse.js


function parse(uuid) {
  if (!esm_node_validate(uuid)) {
    throw TypeError('Invalid UUID');
  }

  let v;
  const arr = new Uint8Array(16); // Parse ########-....-....-....-............

  arr[0] = (v = parseInt(uuid.slice(0, 8), 16)) >>> 24;
  arr[1] = v >>> 16 & 0xff;
  arr[2] = v >>> 8 & 0xff;
  arr[3] = v & 0xff; // Parse ........-####-....-....-............

  arr[4] = (v = parseInt(uuid.slice(9, 13), 16)) >>> 8;
  arr[5] = v & 0xff; // Parse ........-....-####-....-............

  arr[6] = (v = parseInt(uuid.slice(14, 18), 16)) >>> 8;
  arr[7] = v & 0xff; // Parse ........-....-....-####-............

  arr[8] = (v = parseInt(uuid.slice(19, 23), 16)) >>> 8;
  arr[9] = v & 0xff; // Parse ........-....-....-....-############
  // (Use "/" to avoid 32-bit truncation when bit-shifting high-order bytes)

  arr[10] = (v = parseInt(uuid.slice(24, 36), 16)) / 0x10000000000 & 0xff;
  arr[11] = v / 0x100000000 & 0xff;
  arr[12] = v >>> 24 & 0xff;
  arr[13] = v >>> 16 & 0xff;
  arr[14] = v >>> 8 & 0xff;
  arr[15] = v & 0xff;
  return arr;
}

/* harmony default export */ const esm_node_parse = (parse);
;// ../../../node_modules/uuid/dist/esm-node/v35.js



function stringToBytes(str) {
  str = unescape(encodeURIComponent(str)); // UTF8 escape

  const bytes = [];

  for (let i = 0; i < str.length; ++i) {
    bytes.push(str.charCodeAt(i));
  }

  return bytes;
}

const DNS = '6ba7b810-9dad-11d1-80b4-00c04fd430c8';
const URL = '6ba7b811-9dad-11d1-80b4-00c04fd430c8';
function v35(name, version, hashfunc) {
  function generateUUID(value, namespace, buf, offset) {
    var _namespace;

    if (typeof value === 'string') {
      value = stringToBytes(value);
    }

    if (typeof namespace === 'string') {
      namespace = esm_node_parse(namespace);
    }

    if (((_namespace = namespace) === null || _namespace === void 0 ? void 0 : _namespace.length) !== 16) {
      throw TypeError('Namespace must be array-like (16 iterable integer values, 0-255)');
    } // Compute hash of namespace and value, Per 4.3
    // Future: Use spread syntax when supported on all platforms, e.g. `bytes =
    // hashfunc([...namespace, ... value])`


    let bytes = new Uint8Array(16 + value.length);
    bytes.set(namespace);
    bytes.set(value, namespace.length);
    bytes = hashfunc(bytes);
    bytes[6] = bytes[6] & 0x0f | version;
    bytes[8] = bytes[8] & 0x3f | 0x80;

    if (buf) {
      offset = offset || 0;

      for (let i = 0; i < 16; ++i) {
        buf[offset + i] = bytes[i];
      }

      return buf;
    }

    return unsafeStringify(bytes);
  } // Function#name is not settable on some platforms (#270)


  try {
    generateUUID.name = name; // eslint-disable-next-line no-empty
  } catch (err) {} // For CommonJS default export support


  generateUUID.DNS = DNS;
  generateUUID.URL = URL;
  return generateUUID;
}
;// ../../../node_modules/uuid/dist/esm-node/md5.js


function md5(bytes) {
  if (Array.isArray(bytes)) {
    bytes = Buffer.from(bytes);
  } else if (typeof bytes === 'string') {
    bytes = Buffer.from(bytes, 'utf8');
  }

  return external_crypto_default().createHash('md5').update(bytes).digest();
}

/* harmony default export */ const esm_node_md5 = (md5);
;// ../../../node_modules/uuid/dist/esm-node/v3.js


const v3 = v35('v3', 0x30, esm_node_md5);
/* harmony default export */ const esm_node_v3 = (v3);
;// ../../../node_modules/uuid/dist/esm-node/native.js

/* harmony default export */ const esm_node_native = ({
  randomUUID: (external_crypto_default()).randomUUID
});
;// ../../../node_modules/uuid/dist/esm-node/v4.js




function v4(options, buf, offset) {
  if (esm_node_native.randomUUID && !buf && !options) {
    return esm_node_native.randomUUID();
  }

  options = options || {};
  const rnds = options.random || (options.rng || rng)(); // Per 4.4, set bits for version and `clock_seq_hi_and_reserved`

  rnds[6] = rnds[6] & 0x0f | 0x40;
  rnds[8] = rnds[8] & 0x3f | 0x80; // Copy bytes to buffer, if provided

  if (buf) {
    offset = offset || 0;

    for (let i = 0; i < 16; ++i) {
      buf[offset + i] = rnds[i];
    }

    return buf;
  }

  return unsafeStringify(rnds);
}

/* harmony default export */ const esm_node_v4 = (v4);
;// ../../../node_modules/uuid/dist/esm-node/sha1.js


function sha1(bytes) {
  if (Array.isArray(bytes)) {
    bytes = Buffer.from(bytes);
  } else if (typeof bytes === 'string') {
    bytes = Buffer.from(bytes, 'utf8');
  }

  return external_crypto_default().createHash('sha1').update(bytes).digest();
}

/* harmony default export */ const esm_node_sha1 = (sha1);
;// ../../../node_modules/uuid/dist/esm-node/v5.js


const v5 = v35('v5', 0x50, esm_node_sha1);
/* harmony default export */ const esm_node_v5 = (v5);
;// ../../../node_modules/uuid/dist/esm-node/nil.js
/* harmony default export */ const nil = ('00000000-0000-0000-0000-000000000000');
;// ../../../node_modules/uuid/dist/esm-node/version.js


function version(uuid) {
  if (!esm_node_validate(uuid)) {
    throw TypeError('Invalid UUID');
  }

  return parseInt(uuid.slice(14, 15), 16);
}

/* harmony default export */ const esm_node_version = (version);
;// ../../../node_modules/uuid/dist/esm-node/index.js










/***/ }),

/***/ 489:
/***/ ((module) => {

module.exports = require("@aws-sdk/lib-dynamodb");

/***/ }),

/***/ 671:
/***/ ((module) => {

module.exports = require("@aws-sdk/client-dynamodb");

/***/ }),

/***/ 682:
/***/ ((__unused_webpack_module, exports) => {


Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.withLogging = exports.PerformanceMonitor = exports.createLogger = exports.Logger = exports.LogLevel = void 0;
var LogLevel;
(function (LogLevel) {
    LogLevel[LogLevel["DEBUG"] = 0] = "DEBUG";
    LogLevel[LogLevel["INFO"] = 1] = "INFO";
    LogLevel[LogLevel["WARN"] = 2] = "WARN";
    LogLevel[LogLevel["ERROR"] = 3] = "ERROR";
})(LogLevel || (exports.LogLevel = LogLevel = {}));
class Logger {
    constructor(service, environment = "production" || 0) {
        this.service = service;
        this.environment = environment;
        this.logLevel = this.getLogLevel();
    }
    getLogLevel() {
        const level = process.env.LOG_LEVEL?.toUpperCase() || 'INFO';
        switch (level) {
            case 'DEBUG': return LogLevel.DEBUG;
            case 'INFO': return LogLevel.INFO;
            case 'WARN': return LogLevel.WARN;
            case 'ERROR': return LogLevel.ERROR;
            default: return LogLevel.INFO;
        }
    }
    shouldLog(level) {
        return level >= this.logLevel;
    }
    createLogEntry(level, message, context, error) {
        const entry = {
            timestamp: new Date().toISOString(),
            level,
            message,
            service: this.service,
            environment: this.environment
        };
        if (context) {
            entry.context = context;
        }
        if (error) {
            entry.error = {
                name: error.name,
                message: error.message,
                stack: error.stack
            };
        }
        return entry;
    }
    log(level, levelName, message, context, error) {
        if (!this.shouldLog(level))
            return;
        const entry = this.createLogEntry(levelName, message, context, error);
        // In production, use structured JSON logging
        if (this.environment === 'production') {
            console.log(JSON.stringify(entry));
        }
        else {
            // In development, use more readable format
            const contextStr = context ? ` | Context: ${JSON.stringify(context)}` : '';
            const errorStr = error ? ` | Error: ${error.message}` : '';
            console.log(`[${entry.timestamp}] ${levelName}: ${message}${contextStr}${errorStr}`);
        }
    }
    debug(message, context) {
        this.log(LogLevel.DEBUG, 'DEBUG', message, context);
    }
    info(message, context) {
        this.log(LogLevel.INFO, 'INFO', message, context);
    }
    warn(message, context, error) {
        this.log(LogLevel.WARN, 'WARN', message, context, error);
    }
    error(message, context, error) {
        this.log(LogLevel.ERROR, 'ERROR', message, context, error);
    }
    // Convenience methods for common operations
    logRequest(method, path, context) {
        this.info(`Incoming ${method} request`, {
            ...context,
            method,
            path,
            operation: 'request_start'
        });
    }
    logResponse(method, path, statusCode, duration, context) {
        const message = `${method} ${path} - ${statusCode}`;
        const logContext = {
            ...context,
            method,
            path,
            statusCode,
            duration,
            operation: 'request_complete'
        };
        if (statusCode >= 400) {
            this.error(message, logContext);
        }
        else if (statusCode >= 300) {
            this.warn(message, logContext);
        }
        else {
            this.info(message, logContext);
        }
    }
    logDatabaseOperation(operation, table, success, duration, context) {
        const message = `Database ${operation} on ${table} - ${success ? 'SUCCESS' : 'FAILED'}`;
        const logContext = {
            ...context,
            operation: `db_${operation}`,
            table,
            duration,
            success
        };
        if (success) {
            this.info(message, logContext);
        }
        else {
            this.error(message, logContext);
        }
    }
    logAuthentication(success, userId, reason, context) {
        const message = success ? 'Authentication successful' : `Authentication failed: ${reason}`;
        const logContext = {
            ...context,
            userId,
            operation: 'authentication',
            success,
            reason
        };
        if (success) {
            this.info(message, logContext);
        }
        else {
            this.warn(message, logContext);
        }
    }
    logValidationError(errors, context) {
        this.warn('Validation failed', {
            ...context,
            operation: 'validation',
            errors
        });
    }
    logBusinessLogic(operation, success, details, context) {
        const message = `Business operation: ${operation} - ${success ? 'SUCCESS' : 'FAILED'}`;
        const logContext = {
            ...context,
            operation: `business_${operation}`,
            success,
            details
        };
        if (success) {
            this.info(message, logContext);
        }
        else {
            this.error(message, logContext);
        }
    }
}
exports.Logger = Logger;
// Create service-specific loggers
const createLogger = (service) => {
    return new Logger(service);
};
exports.createLogger = createLogger;
// Performance monitoring utility
class PerformanceMonitor {
    constructor(logger, operation, context = {}) {
        this.logger = logger;
        this.operation = operation;
        this.context = context;
        this.startTime = Date.now();
        this.logger.debug(`Starting operation: ${operation}`, {
            ...context,
            operation: `${operation}_start`
        });
    }
    end(success = true, additionalContext) {
        const duration = Date.now() - this.startTime;
        const message = `Operation ${this.operation} completed in ${duration}ms - ${success ? 'SUCCESS' : 'FAILED'}`;
        const logContext = {
            ...this.context,
            ...additionalContext,
            operation: `${this.operation}_complete`,
            duration,
            success
        };
        if (success) {
            this.logger.info(message, logContext);
        }
        else {
            this.logger.error(message, logContext);
        }
        return duration;
    }
    endWithError(error, additionalContext) {
        const duration = Date.now() - this.startTime;
        this.logger.error(`Operation ${this.operation} failed after ${duration}ms`, {
            ...this.context,
            ...additionalContext,
            operation: `${this.operation}_error`,
            duration
        }, error);
        return duration;
    }
}
exports.PerformanceMonitor = PerformanceMonitor;
// Middleware for Lambda request/response logging
const withLogging = (handler, logger) => {
    return async (event, context) => {
        const requestId = context.awsRequestId;
        const startTime = Date.now();
        // Extract request information
        const method = event.requestContext?.http?.method || 'UNKNOWN';
        const path = event.rawPath || event.requestContext?.http?.path || 'UNKNOWN';
        const userAgent = event.headers?.['user-agent'] || 'UNKNOWN';
        const ip = event.requestContext?.http?.sourceIp || 'UNKNOWN';
        const logContext = {
            requestId,
            method,
            path,
            userAgent,
            ip
        };
        logger.logRequest(method, path, logContext);
        try {
            const result = await handler(event, context);
            const duration = Date.now() - startTime;
            logger.logResponse(method, path, result.statusCode || 200, duration, {
                ...logContext,
                responseSize: result.body ? result.body.length : 0
            });
            return result;
        }
        catch (error) {
            const duration = Date.now() - startTime;
            logger.error('Unhandled error in Lambda handler', {
                ...logContext,
                duration
            }, error);
            // Re-throw the error to maintain original behavior
            throw error;
        }
    };
};
exports.withLogging = withLogging;


/***/ }),

/***/ 838:
/***/ ((__unused_webpack_module, exports, __webpack_require__) => {


Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.getDynamoDBClient = void 0;
const client_dynamodb_1 = __webpack_require__(671);
const lib_dynamodb_1 = __webpack_require__(489);
const getDynamoDBClient = () => {
    const clientConfig = {
        region: process.env.AWS_REGION || process.env.REGION || 'us-east-1'
    };
    // Only set endpoint for local development (when DYNAMODB_ENDPOINT is set)
    if (process.env.DYNAMODB_ENDPOINT) {
        clientConfig.endpoint = process.env.DYNAMODB_ENDPOINT;
        // Only set explicit credentials for local development
        clientConfig.credentials = {
            accessKeyId: process.env.AWS_ACCESS_KEY_ID || 'dummy',
            secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || 'dummy'
        };
    }
    // For AWS Lambda, don't set credentials - let IAM role handle it
    const client = new client_dynamodb_1.DynamoDBClient(clientConfig);
    return lib_dynamodb_1.DynamoDBDocumentClient.from(client);
};
exports.getDynamoDBClient = getDynamoDBClient;


/***/ })

/******/ 	});
/************************************************************************/
/******/ 	// The module cache
/******/ 	var __webpack_module_cache__ = {};
/******/ 	
/******/ 	// The require function
/******/ 	function __webpack_require__(moduleId) {
/******/ 		// Check if module is in cache
/******/ 		var cachedModule = __webpack_module_cache__[moduleId];
/******/ 		if (cachedModule !== undefined) {
/******/ 			return cachedModule.exports;
/******/ 		}
/******/ 		// Create a new module (and put it into the cache)
/******/ 		var module = __webpack_module_cache__[moduleId] = {
/******/ 			// no module.id needed
/******/ 			// no module.loaded needed
/******/ 			exports: {}
/******/ 		};
/******/ 	
/******/ 		// Execute the module function
/******/ 		__webpack_modules__[moduleId](module, module.exports, __webpack_require__);
/******/ 	
/******/ 		// Return the exports of the module
/******/ 		return module.exports;
/******/ 	}
/******/ 	
/************************************************************************/
/******/ 	/* webpack/runtime/compat get default export */
/******/ 	(() => {
/******/ 		// getDefaultExport function for compatibility with non-harmony modules
/******/ 		__webpack_require__.n = (module) => {
/******/ 			var getter = module && module.__esModule ?
/******/ 				() => (module['default']) :
/******/ 				() => (module);
/******/ 			__webpack_require__.d(getter, { a: getter });
/******/ 			return getter;
/******/ 		};
/******/ 	})();
/******/ 	
/******/ 	/* webpack/runtime/define property getters */
/******/ 	(() => {
/******/ 		// define getter functions for harmony exports
/******/ 		__webpack_require__.d = (exports, definition) => {
/******/ 			for(var key in definition) {
/******/ 				if(__webpack_require__.o(definition, key) && !__webpack_require__.o(exports, key)) {
/******/ 					Object.defineProperty(exports, key, { enumerable: true, get: definition[key] });
/******/ 				}
/******/ 			}
/******/ 		};
/******/ 	})();
/******/ 	
/******/ 	/* webpack/runtime/hasOwnProperty shorthand */
/******/ 	(() => {
/******/ 		__webpack_require__.o = (obj, prop) => (Object.prototype.hasOwnProperty.call(obj, prop))
/******/ 	})();
/******/ 	
/******/ 	/* webpack/runtime/make namespace object */
/******/ 	(() => {
/******/ 		// define __esModule on exports
/******/ 		__webpack_require__.r = (exports) => {
/******/ 			if(typeof Symbol !== 'undefined' && Symbol.toStringTag) {
/******/ 				Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
/******/ 			}
/******/ 			Object.defineProperty(exports, '__esModule', { value: true });
/******/ 		};
/******/ 	})();
/******/ 	
/************************************************************************/
var __webpack_exports__ = {};
// This entry needs to be wrapped in an IIFE because it uses a non-standard name for the exports (exports).
(() => {
var exports = __webpack_exports__;

Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.handler = void 0;
const lib_dynamodb_1 = __webpack_require__(489);
const config_1 = __webpack_require__(838);
const uuid_1 = __webpack_require__(197);
const logger_1 = __webpack_require__(682);
const TABLE = process.env.DOCTORS_TABLE || "DoctorsTable";
const DOCTOR_BASIC_INFO_TABLE = process.env.DOCTOR_BASIC_INFO_TABLE || "DoctorBasicInfoTable";
const JWT_SECRET = process.env.JWT_SECRET || "dev-secret";
const doc = (0, config_1.getDynamoDBClient)();
const logger = (0, logger_1.createLogger)(process.env.SERVICE_NAME || 'doctors');
// Ensure DynamoDB is using local endpoint in test environment
if (process.env.DYNAMODB_ENDPOINT) {
    logger.info("Using local DynamoDB endpoint", { endpoint: process.env.DYNAMODB_ENDPOINT });
}
function jsonResponse(statusCode, body) {
    return {
        statusCode,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
    };
}
function verifyAuth(event) {
    /*const auth = event.headers?.authorization || event.headers?.Authorization;
    if (!auth) return null;
    const match = auth.match(/^Bearer\s+(.+)$/i);
    if (!match) return null;
    try {
      return jwt.verify(match[1], JWT_SECRET) as any;
    } catch (e) {
      return null;
    }*/
    return true;
}
function validateDoctorData(data) {
    const errors = [];
    if (!data.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
        errors.push("Valid email is required");
    }
    if (!data.firstName || data.firstName.trim().length < 2) {
        errors.push("First name must be at least 2 characters");
    }
    if (!data.lastName || data.lastName.trim().length < 2) {
        errors.push("Last name must be at least 2 characters");
    }
    if (!data.specialization || data.specialization.trim().length < 2) {
        errors.push("Specialization is required");
    }
    if (!data.licenseNumber || data.licenseNumber.trim().length < 3) {
        errors.push("License number is required");
    }
    if (data.experience !== undefined && (data.experience < 0 || data.experience > 50)) {
        errors.push("Experience must be between 0 and 50 years");
    }
    return errors;
}
const handlerImpl = async (event) => {
    // Handle both REST API (SAM local) and HTTP API event formats
    // For REST API events: event.path and event.httpMethod
    // For HTTP API events: event.rawPath and event.requestContext.http.method
    const path = event.path || event.rawPath || event.requestContext.http?.path || event.requestContext.path || "/";
    const method = event.httpMethod || event.requestContext.http?.method || event.requestContext.httpMethod || event.requestContext?.http?.method;
    const requestId = event.requestContext.requestId;
    const logContext = {
        requestId,
        path,
        method,
        userAgent: event.headers?.['user-agent'],
        ip: event.requestContext?.http?.sourceIp
    };
    try {
        // Create a new doctor (admin only)
        if (path === "/doctors" && method === "POST") {
            const monitor = new logger_1.PerformanceMonitor(logger, 'create_doctor', logContext);
            const auth = verifyAuth(event);
            const body = event.body ? JSON.parse(event.body) : {};
            const validationErrors = validateDoctorData(body);
            if (validationErrors.length > 0) {
                logger.logValidationError(validationErrors, logContext);
                monitor.end(false);
                return jsonResponse(400, { message: "Validation failed", errors: validationErrors });
            }
            logger.info('Processing doctor creation request', { ...logContext, email: body.email });
            // Check if email already exists
            const dbStart = Date.now();
            const existingDoctor = await doc.send(new lib_dynamodb_1.QueryCommand({
                TableName: TABLE,
                IndexName: "email-index",
                KeyConditionExpression: "email = :e",
                ExpressionAttributeValues: { ":e": body.email }
            }));
            logger.logDatabaseOperation('query', TABLE, true, Date.now() - dbStart, { ...logContext, index: 'email-index' });
            if ((existingDoctor.Items || []).length > 0) {
                logger.warn('Doctor creation attempt with existing email', { ...logContext, email: body.email });
                monitor.end(false);
                return jsonResponse(409, { message: "Doctor with this email already exists" });
            }
            const doctorId = (0, uuid_1.v4)();
            const now = new Date().toISOString();
            const doctorContext = { ...logContext, doctorId };
            const doctor = {
                doctorId,
                email: body.email,
                firstName: body.firstName,
                lastName: body.lastName,
                specialization: body.specialization,
                licenseNumber: body.licenseNumber,
                phoneNumber: body.phoneNumber || "",
                address: body.address || "",
                bio: body.bio || "",
                experience: body.experience || 0,
                education: body.education || [],
                certifications: body.certifications || [],
                rating: 0,
                reviewCount: 0,
                createdAt: now,
                isActive: true
            };
            const putStart = Date.now();
            await doc.send(new lib_dynamodb_1.PutCommand({ TableName: TABLE, Item: doctor }));
            logger.logDatabaseOperation('put', TABLE, true, Date.now() - putStart, doctorContext);
            logger.logBusinessLogic('doctor_creation', true, { doctorId, email: body.email, specialization: body.specialization }, doctorContext);
            monitor.end(true, { doctorId });
            return jsonResponse(201, { doctorId, message: "Doctor created successfully" });
        }
        // Get all doctors
        if (path === "/doctors" && method === "GET") {
            const monitor = new logger_1.PerformanceMonitor(logger, 'get_doctors', logContext);
            const auth = verifyAuth(event);
            logger.info('Fetching doctors list', { ...logContext, authenticated: !!auth });
            const dbStart = Date.now();
            const result = await doc.send(new lib_dynamodb_1.ScanCommand({ TableName: TABLE }));
            logger.logDatabaseOperation('scan', TABLE, true, Date.now() - dbStart, { ...logContext, itemCount: result.Items?.length });
            const doctors = (result.Items || []).map(doctor => {
                // Remove sensitive information if needed
                return doctor;
            });
            monitor.end(true, { itemCount: doctors.length });
            return jsonResponse(200, { doctors });
        }
        // Get doctors by specialization
        if (path === "/doctors/by-specialization" && method === "GET") {
            const monitor = new logger_1.PerformanceMonitor(logger, 'get_doctors_by_specialization', logContext);
            const specialization = (event.queryStringParameters || {})["specialization"];
            if (!specialization) {
                logger.logValidationError(['specialization query parameter required'], logContext);
                monitor.end(false);
                return jsonResponse(400, { message: "specialization query parameter is required" });
            }
            logger.info('Fetching doctors by specialization', { ...logContext, specialization });
            const dbStart = Date.now();
            const result = await doc.send(new lib_dynamodb_1.QueryCommand({
                TableName: TABLE,
                IndexName: "specialization-index",
                KeyConditionExpression: "specialization = :s",
                ExpressionAttributeValues: { ":s": specialization }
            }));
            logger.logDatabaseOperation('query', TABLE, true, Date.now() - dbStart, { ...logContext, index: 'specialization-index', itemCount: result.Items?.length });
            monitor.end(true, { itemCount: result.Items?.length });
            return jsonResponse(200, { doctors: result.Items || [] });
        }
        // Comprehensive search doctors across all 4 tables
        if (path === "/doctors/search" && method === "GET") {
            const monitor = new logger_1.PerformanceMonitor(logger, 'comprehensive_search_doctors', logContext);
            const queryParams = event.queryStringParameters || {};
            const { specialty, name, location, minRating, maxPrice, serviceType, availableOn, limit = "20" } = queryParams;
            // At least one search parameter is required
            if (!specialty && !name && !location && !minRating && !maxPrice && !serviceType && !availableOn) {
                logger.logValidationError(['at least one search parameter required'], logContext);
                monitor.end(false);
                return jsonResponse(400, {
                    message: "At least one search parameter is required",
                    supportedParams: ["specialty", "name", "location", "minRating", "maxPrice", "serviceType", "availableOn", "limit"]
                });
            }
            logger.info('Performing comprehensive doctor search', {
                ...logContext,
                searchParams: { specialty, name, location, minRating, maxPrice, serviceType, availableOn, limit }
            });
            // Force lambda reload - specialty filter fix applied
            logger.info('SPECIALTY FILTER FIX: Specialty filtering now done after aggregation', { specialty });
            try {
                // Step 1: Search DoctorBasicInfoTable for matching doctors
                const basicInfoSearchStart = Date.now();
                let filterExpression = "";
                const expressionAttributeValues = {};
                const expressionAttributeNames = {};
                const filterConditions = [];
                // Build filter expression for basic info search
                // Note: We'll do specialty filtering after aggregation since specialties 
                // are stored in the profile table, not basic info table
                // if (specialty) {
                //   filterConditions.push("contains(#title, :specialty)");
                //   expressionAttributeNames["#title"] = "title";
                //   expressionAttributeValues[":specialty"] = specialty;
                // }
                if (name) {
                    filterConditions.push("contains(#name, :name)");
                    expressionAttributeNames["#name"] = "name";
                    expressionAttributeValues[":name"] = name;
                }
                if (location) {
                    filterConditions.push("contains(#location, :location)");
                    expressionAttributeNames["#location"] = "location";
                    expressionAttributeValues[":location"] = location;
                }
                if (minRating) {
                    filterConditions.push("#rating >= :minRating");
                    expressionAttributeNames["#rating"] = "rating";
                    expressionAttributeValues[":minRating"] = parseFloat(minRating);
                }
                // Always filter for active doctors
                filterConditions.push("#isActive = :isActive");
                expressionAttributeNames["#isActive"] = "isActive";
                expressionAttributeValues[":isActive"] = true;
                filterExpression = filterConditions.length > 0 ? filterConditions.join(" AND ") : "";
                const scanCommand = new lib_dynamodb_1.ScanCommand({
                    TableName: process.env.DOCTOR_BASIC_INFO_TABLE || "DoctorBasicInfoTable",
                    FilterExpression: filterExpression || undefined,
                    ExpressionAttributeNames: Object.keys(expressionAttributeNames).length > 0 ? expressionAttributeNames : undefined,
                    ExpressionAttributeValues: Object.keys(expressionAttributeValues).length > 0 ? expressionAttributeValues : undefined,
                    Limit: parseInt(limit) * 2 // Get more than needed to account for filtering
                });
                const basicInfoResult = await doc.send(scanCommand);
                const basicInfoDuration = Date.now() - basicInfoSearchStart;
                logger.logDatabaseOperation('scan', process.env.DOCTOR_BASIC_INFO_TABLE || "DoctorBasicInfoTable", true, basicInfoDuration, {
                    ...logContext,
                    operation: 'search_basic_info',
                    itemCount: basicInfoResult.Items?.length,
                    filterExpression
                });
                if (!basicInfoResult.Items || basicInfoResult.Items.length === 0) {
                    monitor.end(true, { itemCount: 0 });
                    return jsonResponse(200, { doctors: [], totalCount: 0 });
                }
                // Step 2: For each matching doctor, get comprehensive profile
                const doctorIds = basicInfoResult.Items.map(item => item.doctorId);
                const aggregationStart = Date.now();
                const comprehensiveProfiles = await Promise.all(doctorIds.map(async (doctorId) => {
                    try {
                        // Get data from all 4 tables
                        const [basicInfo, profile, services, availability] = await Promise.all([
                            // Basic info (already have it, but get fresh copy for consistency)
                            doc.send(new lib_dynamodb_1.GetCommand({
                                TableName: process.env.DOCTOR_BASIC_INFO_TABLE || "DoctorBasicInfoTable",
                                Key: { doctorId }
                            })),
                            // Profile info
                            doc.send(new lib_dynamodb_1.GetCommand({
                                TableName: process.env.DOCTOR_PROFILE_TABLE || "DoctorProfileTable",
                                Key: { doctorId }
                            })),
                            // Consultation services
                            doc.send(new lib_dynamodb_1.ScanCommand({
                                TableName: process.env.CONSULTATION_SERVICES_TABLE || "ConsultationServicesTable",
                                FilterExpression: "doctorId = :doctorId AND isEnabled = :isEnabled",
                                ExpressionAttributeValues: {
                                    ":doctorId": doctorId,
                                    ":isEnabled": true
                                }
                            })),
                            // Availability
                            doc.send(new lib_dynamodb_1.ScanCommand({
                                TableName: process.env.DOCTOR_AVAILABILITY_TABLE || "DoctorAvailabilityTable",
                                FilterExpression: "doctorId = :doctorId",
                                ExpressionAttributeValues: {
                                    ":doctorId": doctorId
                                },
                                Limit: 1
                            }))
                        ]);
                        const basicInfoData = basicInfo.Item;
                        const profileData = profile.Item;
                        const servicesData = services.Items || [];
                        const availabilityData = availability.Items?.[0];
                        if (!basicInfoData)
                            return null;
                        // Build comprehensive profile
                        const comprehensiveProfile = {
                            // Basic Information
                            doctorId: basicInfoData.doctorId,
                            name: basicInfoData.name,
                            title: basicInfoData.title,
                            location: basicInfoData.location,
                            rating: basicInfoData.rating,
                            yearsExperience: basicInfoData.yearsExperience,
                            imagePath: basicInfoData.imagePath,
                            isActive: basicInfoData.isActive,
                            createdAt: basicInfoData.createdAt,
                            updatedAt: basicInfoData.updatedAt,
                            // Profile Information (with defaults if not found)
                            educationalQualification: profileData?.educationalQualification || '',
                            specialties: profileData?.specialties || [basicInfoData.title],
                            bio: profileData?.bio || '',
                            profileImagePath: profileData?.profileImagePath || basicInfoData.imagePath,
                            reviews: profileData?.reviews || [],
                            // Consultation Services
                            consultationServices: servicesData,
                            // Availability (with default if not found)
                            availability: availabilityData || {
                                availabilityId: `${doctorId}#default`,
                                doctorId,
                                availableDays: [],
                                workStartTime: '09:00 AM',
                                workEndTime: '05:00 PM',
                                timeSlots: [],
                                isRecurring: true,
                                createdAt: new Date().toISOString()
                            }
                        };
                        return comprehensiveProfile;
                    }
                    catch (error) {
                        logger.error(`Error aggregating profile for doctor ${doctorId}`, { doctorId }, error);
                        return null;
                    }
                }));
                const aggregationDuration = Date.now() - aggregationStart;
                logger.info('Completed profile aggregation', {
                    ...logContext,
                    operation: 'aggregate_profiles',
                    duration: aggregationDuration,
                    doctorCount: doctorIds.length,
                    successCount: comprehensiveProfiles.filter(p => p !== null).length
                });
                // Step 3: Apply additional filters on aggregated data
                let filteredProfiles = comprehensiveProfiles.filter((profile) => profile !== null);
                // Filter by specialty in profile specialties array
                if (specialty) {
                    logger.info('Filtering by specialty', {
                        ...logContext,
                        specialty,
                        profileCount: filteredProfiles.length,
                        sampleSpecialties: filteredProfiles.slice(0, 3).map(p => ({
                            doctorId: p.doctorId,
                            specialties: p.specialties,
                            title: p.title
                        }))
                    });
                    filteredProfiles = filteredProfiles.filter(profile => {
                        const matchesSpecialties = Array.isArray(profile.specialties) &&
                            profile.specialties.some((s) => typeof s === 'string' && s.toLowerCase().includes(specialty.toLowerCase()));
                        const matchesTitle = typeof profile.title === 'string' &&
                            profile.title.toLowerCase().includes(specialty.toLowerCase());
                        const matches = matchesSpecialties || matchesTitle;
                        if (matches) {
                            logger.info('Doctor matches specialty filter', {
                                ...logContext,
                                doctorId: profile.doctorId,
                                specialties: profile.specialties,
                                title: profile.title,
                                matchesSpecialties,
                                matchesTitle
                            });
                        }
                        return matches;
                    });
                    logger.info('After specialty filtering', {
                        ...logContext,
                        specialty,
                        remainingCount: filteredProfiles.length
                    });
                }
                // Filter by service type
                if (serviceType) {
                    filteredProfiles = filteredProfiles.filter(profile => profile.consultationServices.some(service => service.type.toLowerCase() === serviceType.toLowerCase()));
                }
                // Filter by max price
                if (maxPrice) {
                    const maxPriceNum = parseFloat(maxPrice);
                    filteredProfiles = filteredProfiles.filter(profile => profile.consultationServices.some(service => service.pricePerHour <= maxPriceNum));
                }
                // Filter by availability on specific day
                if (availableOn) {
                    filteredProfiles = filteredProfiles.filter(profile => {
                        if (!profile.availability)
                            return false;
                        // Ensure availableDays is an array
                        const availableDays = profile.availability.availableDays;
                        if (!Array.isArray(availableDays))
                            return false;
                        // Check if the requested day is available
                        return availableDays.some(day => day && typeof day === 'string' &&
                            day.toLowerCase() === availableOn.toLowerCase());
                    });
                }
                // Step 4: Sort by rating (highest first) and limit results
                filteredProfiles.sort((a, b) => b.rating - a.rating);
                const limitNum = parseInt(limit);
                const finalResults = filteredProfiles.slice(0, limitNum);
                monitor.end(true, {
                    itemCount: finalResults.length,
                    totalScanned: basicInfoResult.Items.length,
                    aggregationDuration,
                    totalDuration: Date.now() - basicInfoSearchStart
                });
                return jsonResponse(200, {
                    doctors: finalResults,
                    totalCount: finalResults.length,
                    searchParams: { specialty, name, location, minRating, maxPrice, serviceType, availableOn, limit }
                });
            }
            catch (error) {
                logger.error('Error in comprehensive doctor search', logContext, error);
                monitor.end(false);
                return jsonResponse(500, {
                    message: "Internal server error during search",
                    error: error.message
                });
            }
        }
        // Get doctor by email
        if (path === "/doctors/by-email" && method === "GET") {
            const monitor = new logger_1.PerformanceMonitor(logger, 'get_doctor_by_email', logContext);
            const email = (event.queryStringParameters || {})["email"];
            if (!email) {
                logger.logValidationError(['email query parameter required'], logContext);
                monitor.end(false);
                return jsonResponse(400, { message: "email query parameter is required" });
            }
            logger.info('Fetching doctor by email', { ...logContext, email });
            const dbStart = Date.now();
            const result = await doc.send(new lib_dynamodb_1.QueryCommand({
                TableName: TABLE,
                IndexName: "email-index",
                KeyConditionExpression: "email = :e",
                ExpressionAttributeValues: { ":e": email }
            }));
            logger.logDatabaseOperation('query', TABLE, true, Date.now() - dbStart, { ...logContext, index: 'email-index', itemCount: result.Items?.length });
            monitor.end(true, { itemCount: result.Items?.length });
            return jsonResponse(200, { doctors: result.Items || [] });
        }
        // Handle doctor-specific routes
        const doctorIdMatch = path.match(/^\/doctors\/([^\/]+)(\/.*)?$/);
        if (doctorIdMatch) {
            const doctorId = decodeURIComponent(doctorIdMatch[1]);
            const subPath = doctorIdMatch[2] || "";
            const doctorContext = { ...logContext, doctorId };
            // Get specific doctor details
            if (subPath === "" && method === "GET") {
                const monitor = new logger_1.PerformanceMonitor(logger, 'get_doctor', doctorContext);
                logger.info('Fetching doctor details', doctorContext);
                const dbStart = Date.now();
                const result = await doc.send(new lib_dynamodb_1.GetCommand({
                    TableName: TABLE,
                    Key: { doctorId }
                }));
                logger.logDatabaseOperation('get', TABLE, true, Date.now() - dbStart, doctorContext);
                if (!result.Item) {
                    logger.warn('Doctor not found', doctorContext);
                    monitor.end(false);
                    return jsonResponse(404, { message: "Doctor not found" });
                }
                monitor.end(true);
                return jsonResponse(200, result.Item);
            }
            // Update doctor information
            if (subPath === "" && method === "PUT") {
                const monitor = new logger_1.PerformanceMonitor(logger, 'update_doctor', doctorContext);
                const auth = verifyAuth(event);
                const body = event.body ? JSON.parse(event.body) : {};
                const updateData = body;
                logger.info('Updating doctor', { ...doctorContext, authenticated: !!auth, fieldsToUpdate: Object.keys(body) });
                // Build update expression
                const expressions = [];
                const attrVals = {};
                const attrNames = {};
                let i = 0;
                for (const [key, value] of Object.entries(updateData)) {
                    if (value !== undefined) {
                        i++;
                        const nameKey = `#n${i}`;
                        const valKey = `:v${i}`;
                        expressions.push(`${nameKey} = ${valKey}`);
                        attrNames[nameKey] = key;
                        attrVals[valKey] = value;
                    }
                }
                if (expressions.length === 0) {
                    logger.logValidationError(['no fields to update'], doctorContext);
                    monitor.end(false);
                    return jsonResponse(400, { message: "No fields to update" });
                }
                // Add updatedAt timestamp
                i++;
                expressions.push(`#n${i} = :v${i}`);
                attrNames[`#n${i}`] = "updatedAt";
                attrVals[`:v${i}`] = new Date().toISOString();
                const updateExpr = "SET " + expressions.join(", ");
                const dbStart = Date.now();
                await doc.send(new lib_dynamodb_1.UpdateCommand({
                    TableName: TABLE,
                    Key: { doctorId },
                    UpdateExpression: updateExpr,
                    ExpressionAttributeNames: attrNames,
                    ExpressionAttributeValues: attrVals
                }));
                logger.logDatabaseOperation('update', TABLE, true, Date.now() - dbStart, doctorContext);
                logger.logBusinessLogic('doctor_update', true, { fieldsUpdated: Object.keys(body) }, doctorContext);
                monitor.end(true);
                return jsonResponse(200, { message: "Doctor updated successfully" });
            }
            // Delete doctor
            if (subPath === "" && method === "DELETE") {
                const monitor = new logger_1.PerformanceMonitor(logger, 'delete_doctor', doctorContext);
                const auth = verifyAuth(event);
                logger.info('Deleting doctor', { ...doctorContext, authenticated: !!auth });
                const dbStart = Date.now();
                await doc.send(new lib_dynamodb_1.DeleteCommand({
                    TableName: TABLE,
                    Key: { doctorId }
                }));
                logger.logDatabaseOperation('delete', TABLE, true, Date.now() - dbStart, doctorContext);
                logger.logBusinessLogic('doctor_deletion', true, {}, doctorContext);
                monitor.end(true);
                return jsonResponse(200, { message: "Doctor deleted successfully" });
            }
        }
        // Debug endpoint - return extracted values for troubleshooting
        if (path === "/doctors/debug") {
            return jsonResponse(200, {
                debug: {
                    extractedPath: path,
                    extractedMethod: method,
                    eventKeys: Object.keys(event),
                    eventPath: event.path,
                    eventHttpMethod: event.httpMethod,
                    eventRawPath: event.rawPath,
                    requestContextKeys: Object.keys(event.requestContext || {}),
                    requestContextHttpMethod: event.requestContext?.httpMethod,
                    requestContextHttpPath: event.requestContext?.http?.path,
                    queryParams: event.queryStringParameters
                }
            });
        }
        logger.warn('Route not found', logContext);
        return jsonResponse(404, { message: "Route not found" });
    }
    catch (err) {
        logger.error('Unhandled error in handler', logContext, err);
        return jsonResponse(500, {
            message: "Internal server error",
            error: err.message
        });
    }
};
// Export handler with logging middleware
exports.handler = (0, logger_1.withLogging)(handlerImpl, logger);

})();

module.exports = __webpack_exports__;
/******/ })()
;