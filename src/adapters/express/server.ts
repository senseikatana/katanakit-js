import type { IncomingMessage } from "node:http";

import cors from "cors";
import express, { type Application, type NextFunction, type Request, type Response } from "express";

import { onLogger } from "@/core/services/logger.service.js";

import router from "./router.js";

/** An HTTP request augmented with the raw JSON body captured during parsing. */
type RequestWithRawBody = IncomingMessage & { rawBody?: Buffer };

/**
 * ExpressService - Singleton para el servidor Express.
 *
 * Aplica el patrón Singleton: una única instancia centraliza la creación,
 * configuración de middlewares, rutas, manejo de errores y ciclo de vida del
 * servidor HTTP (start/stop). Idempotente: crear, finalizar y arrancar son
 * operaciones seguras de repetir.
 *
 * @example
 * ```ts
 * const app = ExpressService.getInstance().onCreate();
 * app.use("/assistant", onCreateAssistantRouter());
 * ExpressService.getInstance().onStart(3000, "localhost");
 * ```
 */
export class ExpressService {
	private static instance: ExpressService;

	/** Express application instance. */
	private app: Application | null = null;
	/** Whether the HTTP server has been started. */
	private started = false;
	/** Whether the error handler / 404 catch-all has been registered. */
	private finalized = false;

	/** Constructor privado - enforce singleton. */
	private constructor() {}

	/**
	 * Obtiene la instancia única del ExpressService (Singleton).
	 *
	 * @returns La instancia única de {@link ExpressService}.
	 */
	static getInstance(): ExpressService {
		if (!ExpressService.instance) {
			ExpressService.instance = new ExpressService();
		}
		return ExpressService.instance;
	}

	/**
	 * Returns the raw request body buffer captured by the JSON parser, if any.
	 * Needed to verify webhook signatures (e.g. `X-Hub-Signature-256`).
	 *
	 * @param request - The Express request.
	 * @returns The raw body buffer, or `undefined` when not available.
	 */
	onGetRawBody(request: Request): Buffer | undefined {
		return (request as unknown as RequestWithRawBody).rawBody;
	}

	/**
	 * Set up CORS, JSON body parser and URL-encoded middleware.
	 * The JSON parser also captures the raw body for signature verification.
	 *
	 * @param expressApp - Express application instance
	 *
	 * @example
	 * ```ts
	 * const expressApp = express();
	 * onExpressSetupMiddlewares(expressApp);
	 * ```
	 */
	private onSetupMiddlewares(expressApp: Application): void {
		const origins = (process.env.CORS_ORIGINS?.split(",") ?? ["http://localhost:3000"])
			.map((origin) => origin.trim())
			.filter(Boolean);

		expressApp.use(
			cors({
				origin: origins,
				methods: ["GET", "POST", "PUT", "DELETE"],
			}),
		);
		expressApp.disable("x-powered-by");
		expressApp.use(
			express.json({
				limit: "100kb",
				verify: (req, _res, buf) => {
					(req as RequestWithRawBody).rawBody = buf;
				},
			}),
		);
		expressApp.use(express.urlencoded({ extended: true, limit: "100kb" }));
	}

	/**
	 * Set up health check and application routes.
	 *
	 * @param expressApp - Express application instance
	 *
	 * @example
	 * ```ts
	 * onExpressSetupRoutes(expressApp);
	 * // GET /health returns { status: "ok", timestamp: "..." }
	 * ```
	 */
	private onSetupRoutes(expressApp: Application): void {
		expressApp.get("/health", (_request: Request, response: Response) => {
			return response.json({
				status: "ok",
				timestamp: new Date().toISOString(),
			});
		});

		expressApp.use("/", router);
	}

	/**
	 * Set up global error handling and 404 fallback. Register this AFTER all
	 * channel routers are mounted so it does not shadow them.
	 *
	 * @param expressApp - Express application instance
	 *
	 * @example
	 * ```ts
	 * onExpressSetupErrorHandling(expressApp);
	 * // Unhandled errors return 500, unknown routes return 404
	 * ```
	 */
	private onSetupErrorHandling(expressApp: Application): void {
		expressApp.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
			onLogger("Unhandled error:", err, "error");
			res.status(500).json({ error: "Internal Server Error" });
		});

		expressApp.use((_req: Request, res: Response) => {
			res.status(404).json({ error: "Not Found" });
		});
	}

	/**
	 * Create and configure the Express application. Mount channel routers on the
	 * returned app BEFORE calling {@link onFinalize} / {@link onStart},
	 * otherwise the 404 catch-all will shadow them.
	 *
	 * @returns Configured Express Application instance
	 *
	 * @example
	 * ```ts
	 * const expressApp = ExpressService.getInstance().onCreate();
	 * expressApp.use("/assistant", onCreateAssistantRouter());
	 * ```
	 */
	onCreate(): Application {
		if (this.app) return this.app;

		this.app = express();
		this.onSetupMiddlewares(this.app);
		this.onSetupRoutes(this.app);

		return this.app;
	}

	/**
	 * Registers the error handler and 404 catch-all. Idempotent. Call this after
	 * mounting every channel router so it runs last. {@link onStart}
	 * invokes it automatically.
	 *
	 * @example
	 * ```ts
	 * ExpressService.getInstance().onGetApp().use("/assistant", onCreateAssistantRouter());
	 * ExpressService.getInstance().onFinalize();
	 * ```
	 */
	onFinalize(): void {
		if (this.finalized) return;
		this.finalized = true;
		this.onSetupErrorHandling(this.onCreate());
	}

	/**
	 * Start the Express HTTP server. Idempotent - subsequent calls are no-ops.
	 * Finalizes error handling before listening.
	 *
	 * @param port - Port to listen on (default: 3000)
	 * @param host - Host to bind to (default: "localhost")
	 *
	 * @example
	 * ```ts
	 * ExpressService.getInstance().onStart(3000, "localhost");
	 * // Server running on http://localhost:3000
	 * ```
	 */
	onStart(port = 3000, host = "localhost"): void {
		if (this.started) return;
		this.started = true;

		this.onFinalize();
		const expressApp = this.onCreate();

		expressApp.listen(port, host, () => {
			onLogger(`Server running on http://${host}:${port}`);
		});
	}

	/**
	 * Get the Express application instance. Creates it if it doesn't exist.
	 *
	 * @returns Express Application instance
	 *
	 * @example
	 * ```ts
	 * const expressApp = ExpressService.getInstance().onGetApp();
	 * expressApp.get("/custom", (req, res) => res.json({ ok: true }));
	 * ```
	 */
	onGetApp(): Application {
		return this.onCreate();
	}
}

/* -------------------------------------------------------------------------- */
/* Wrappers (backward compatibility)                                          */
/* -------------------------------------------------------------------------- */

/**
 * Returns the raw request body buffer captured by the JSON parser, if any.
 * Needed to verify webhook signatures (e.g. `X-Hub-Signature-256`).
 *
 * @param request - The Express request.
 * @returns The raw body buffer, or `undefined` when not available.
 */
export function onGetRawBody(request: Request): Buffer | undefined {
	return ExpressService.getInstance().onGetRawBody(request);
}

/**
 * Create and configure the Express application. Mount channel routers on the
 * returned app BEFORE calling {@link onExpressFinalize} / {@link onExpressStart},
 * otherwise the 404 catch-all will shadow them.
 *
 * @returns Configured Express Application instance
 *
 * @example
 * ```ts
 * const expressApp = onExpressCreate();
 * expressApp.use("/assistant", onCreateAssistantRouter());
 * onExpressStart();
 * ```
 */
export const onExpressCreate = (): Application => ExpressService.getInstance().onCreate();

/**
 * Registers the error handler and 404 catch-all. Idempotent. Call this after
 * mounting every channel router so it runs last. {@link onExpressStart}
 * invokes it automatically.
 *
 * @example
 * ```ts
 * onExpressGetApp().use("/assistant", onCreateAssistantRouter());
 * onExpressFinalize();
 * ```
 */
export const onExpressFinalize = (): void => ExpressService.getInstance().onFinalize();

/**
 * Start the Express HTTP server. Idempotent - subsequent calls are no-ops.
 * Finalizes error handling before listening.
 *
 * @param port - Port to listen on (default: 3000)
 * @param host - Host to bind to (default: "localhost")
 *
 * @example
 * ```ts
 * onExpressStart(3000, "localhost");
 * // Server running on http://localhost:3000
 * ```
 */
export const onExpressStart = (port = 3000, host = "localhost"): void =>
	ExpressService.getInstance().onStart(port, host);

/**
 * Get the Express application instance. Creates it if it doesn't exist.
 *
 * @returns Express Application instance
 *
 * @example
 * ```ts
 * const expressApp = onExpressGetApp();
 * expressApp.get("/custom", (req, res) => res.json({ ok: true }));
 * ```
 */
export const onExpressGetApp = (): Application => ExpressService.getInstance().onGetApp();
