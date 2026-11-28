import type { LogLevel } from "@/types/index.js";

/** LoggerService - Singleton para logging Aplica el patrón Singleton para garantizar una única instancia de logger. */
export class LoggerService {
	private static instance: LoggerService;
	/** Optional prefix prepended to every message. Empty = no prefix (default). */
	private context: string;

	/** Constructor privado - enforce singleton */
	private constructor() {
		this.context = "";
	}

	/** Obtiene la instancia única del LoggerService (Singleton) */
	static getInstance(): LoggerService {
		if (!LoggerService.instance) {
			LoggerService.instance = new LoggerService();
		}
		return LoggerService.instance;
	}

	/** Configura el prefijo de contexto. Vacío ("") lo elimina. */
	setContext(context: string): void {
		this.context = context;
	}

	/** Builds the effective message: `[context] message` only when a context is set. */
	private format(message: string): string {
		return this.context ? `[${this.context}] ${message}` : message;
	}

	/**
	 * Logs a message with optional data and level.
	 * Maps directly onto the native `console` methods (`log`, `warn`, `error`).
	 *
	 * @param message - The message to log.
	 * @param data - Optional data to attach to the log.
	 * @param level - The log level. Defaults to `"log"`.
	 *
	 * @example
	 * ```ts
	 * import { logger } from "katanakit-js";
	 *
	 * logger("Application started");
	 * logger("Cache miss", undefined, "warn");
	 * logger("Database timeout", { query: "SELECT 1" }, "error");
	 * ```
	 */
	log(message: string, data?: unknown, level: LogLevel = "log"): void {
		if (data !== undefined) {
			console[level](this.format(message), data);
			return;
		}
		console[level](this.format(message));
	}

	/**
	 * Logs a message at the "warn" level.
	 *
	 * @param message - The message to log.
	 * @param data - Optional data to attach to the log.
	 *
	 * @example
	 * ```ts
	 * logWarn("Cache miss", { key: "user:123" });
	 * ```
	 */
	logWarn(message: string, data?: unknown): void {
		this.log(message, data, "warn");
	}

	/**
	 * Logs a message at the "error" level.
	 *
	 * @param message - The message to log.
	 * @param data - Optional error data to attach to the log.
	 *
	 * @example
	 * ```ts
	 * logError("Database timeout", { query: "SELECT 1", duration: 5000 });
	 * ```
	 */
	logError(message: string, data?: unknown): void {
		this.log(message, data, "error");
	}

	/**
	 * Clears the console.
	 *
	 * @example
	 * ```ts
	 * loggerClear();
	 * ```
	 */
	clear(): void {
		console.clear();
	}

	/**
	 * Displays tabular data in the console.
	 *
	 * @param data - The data to display as a table.
	 *
	 * @example
	 * ```ts
	 * loggerTable([{ id: 1, name: "Alice" }, { id: 2, name: "Bob" }]);
	 * ```
	 */
	table(data: unknown): void {
		console.table(data);
	}
}

export function onLogger(message: string, data?: unknown, level: LogLevel = "log"): void {
	LoggerService.getInstance().log(message, data, level);
}

export function onLoggerWarn(message: string, data?: unknown): void {
	LoggerService.getInstance().logWarn(message, data);
}

export function onLoggerError(message: string, data?: unknown): void {
	LoggerService.getInstance().logError(message, data);
}

export function onLoggerTable(data: unknown): void {
	LoggerService.getInstance().table(data);
}

export function onLoggerSetContext(context: string): void {
	LoggerService.getInstance().setContext(context);
}

export function onLoggerClear(): void {
	LoggerService.getInstance().clear();
}
