import type { ApiError, ISerializedError } from "@/types/index.js";

/** Default error messages by HTTP status code. */
const ERROR_DEFAULTS: Record<number, string> = {
	400: "Bad Request",
	401: "Unauthorized",
	403: "Forbidden",
	404: "Not Found",
	500: "Internal Server Error",
};

/**
 * ErrorService — Singleton facade over error creation and normalization.
 *
 * Applies the **Singleton** pattern (one shared instance via
 * {@link ErrorService.getInstance}) and the **Facade** pattern: each public
 * method hides the status-code message defaults and the raw-error mapping
 * behind one call. Everything is pure — no state, no I/O — so the instance is
 * safe to share across environments (Node, Bun, browser, SSR).
 *
 * Every public method uses the `use*` prefix per `CONTRIBUTING.md`; the module
 * level `use*` functions below are thin wrappers kept for call-site ergonomics.
 *
 * @example
 * ```ts
 * import { errorCustom } from "katanakit-js";
 *
 * const error = errorCustom("User not found", 404);
 * // { message: "User not found", code: 404 }
 * ```
 */
export class ErrorService {
	private static instance: ErrorService;

	/** Private constructor — enforce Singleton. */
	private constructor() {}

	/** Returns the shared instance (Singleton). */
	static getInstance(): ErrorService {
		if (!ErrorService.instance) {
			ErrorService.instance = new ErrorService();
		}
		return ErrorService.instance;
	}

	/**
	 * Serialize an error into a plain object.
	 * Uses sensible defaults based on the status code when message is omitted.
	 *
	 * @param message - Error message (falls back to status code default)
	 * @param code - HTTP status code (default: 400)
	 * @returns Serialized error with message and code
	 *
	 * @example
	 * ```ts
	 * const err = errorSerialize("User not found", 404);
	 * // { message: "User not found", code: 404 }
	 *
	 * const err2 = errorSerialize("", 500);
	 * // { message: "Internal Server Error", code: 500 }
	 * ```
	 */
	errorSerialize(message = "", code = 400): ISerializedError {
		return {
			message: message || ERROR_DEFAULTS[code] || "Error",
			code,
		};
	}

	/**
	 * Create a custom error object. Use with `onLogger` for consistent error logging.
	 *
	 * @param msg - Error message
	 * @param code - HTTP status code
	 * @returns Serialized error with message and code
	 *
	 * @example
	 * ```ts
	 * import { errorCustom, onLogger } from "katanakit-js";
	 *
	 * const error = errorCustom("User not found", 404);
	 * onLogger(error.message, error, "error");
	 * // { message: "User not found", code: 404 }
	 * ```
	 */
	errorCustom(msg: string, code: number): ISerializedError {
		return this.errorSerialize(msg, code);
	}

	/**
	 * Normalizes any thrown value into the shared {@link ApiError} shape.
	 *
	 * Reads `message`, numeric `status` (or `statusCode`, used by some SDKs) and
	 * `details` when present; every other value becomes a generic error. This is
	 * the canonical mapper for `onAttempt()` at service boundaries.
	 *
	 * @param error - The caught value (`Error`, SDK error object, string, …).
	 * @param fallbackStatus - Status used when the value has none (default: `0`).
	 * @returns A serializable `{ message, status, details? }` error.
	 *
	 * @example
	 * ```ts
	 * import { onAttempt, errorNormalize } from "katanakit-js";
	 *
	 * const result = await onAttempt(() => sdk.call(), errorNormalize);
	 * if (!result.ok) console.error(result.error.status, result.error.message);
	 * ```
	 */
	errorNormalize(error: unknown, fallbackStatus = 0): ApiError {
		if (error && typeof error === "object") {
			const record = error as {
				message?: unknown;
				status?: unknown;
				statusCode?: unknown;
				details?: unknown;
			};
			const status =
				typeof record.status === "number"
					? record.status
					: typeof record.statusCode === "number"
						? record.statusCode
						: fallbackStatus;
			return {
				message: typeof record.message === "string" ? record.message : "Unknown error",
				status,
				// Bound string details so a huge upstream body can't be persisted verbatim.
				details: typeof record.details === "string" ? record.details.slice(0, 2000) : record.details,
			};
		}
		return {
			message: typeof error === "string" ? error : "Unknown error",
			status: fallbackStatus,
		};
	}
}

export function onSerializeError(message = "", code = 400): ISerializedError {
	return ErrorService.getInstance().errorSerialize(message, code);
}

export function onCustomError(msg: string, code: number): ISerializedError {
	return ErrorService.getInstance().errorCustom(msg, code);
}

export function onErrorNormalize(error: unknown, fallbackStatus = 0): ApiError {
	return ErrorService.getInstance().errorNormalize(error, fallbackStatus);
}

export const onErrorCustom = onCustomError;
