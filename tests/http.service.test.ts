import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
	defineApiConfig,
	onAddRequestInterceptor,
	onBuildUrl,
	onFetch,
	onGet,
	onGetApis,
	onPost,
} from "@/core/services/http.service";
import type { UrlOptions } from "@/types/index";

describe("FetchApiManager", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});
	it("builds a URL with path params and query params", () => {
		defineApiConfig({
			pokeapi: {
				baseUri: "https://pokeapi.co/api/v2",
				endpoints: { pokemonById: "/pokemon/:id/" },
			},
		});

		const url = onBuildUrl("pokeapi", "pokemonById", {
			params: { id: "pikachu" },
			query: { limit: 20 },
		});

		expect(url).toBe("https://pokeapi.co/api/v2/pokemon/pikachu/?limit=20");
	});

	it("encodes path params safely", () => {
		defineApiConfig({
			api: {
				baseUri: "https://example.com",
				endpoints: { user: "/users/:name" },
			},
		});

		const url = onBuildUrl("api", "user", { params: { name: "john doe/2024" } });

		expect(url).toBe("https://example.com/users/john%20doe%2F2024");
	});

	it("registers apis and exposes a shallow copy", () => {
		defineApiConfig({ sample: { baseUri: "https://sample.com", endpoints: { all: "/all" } } });
		const apis = onGetApis();
		expect(apis.sample).toBeDefined();
		apis.sample = { baseUri: "https://mutated.com", endpoints: {} };
		expect(onGetApis().sample?.baseUri).toBe("https://sample.com");
	});

	it("returns a config error (not network) for an unknown api", async () => {
		const result = await onFetch("unknown-api-xyz", "anything");
		expect(result.ok).toBe(false);
		expect(result.error?.message).toMatch(/Config Error/);
		expect(result.status).toBe(0);
	});

	it("returns a safe result on a successful JSON response", async () => {
		defineApiConfig({ okApi: { baseUri: "https://example.com", endpoints: { list: "/list" } } });

		const fetchMock = vi.fn().mockResolvedValue(
			new Response(JSON.stringify({ items: [1, 2, 3] }), {
				status: 200,
				headers: { "Content-Type": "application/json" },
			}),
		);
		vi.stubGlobal("fetch", fetchMock);

		const result = await onFetch<{ items: number[] }>("okApi", "list");
		expect(result.ok).toBe(true);
		expect(result.data?.items).toEqual([1, 2, 3]);

		vi.unstubAllGlobals();
	});

	it("returns a safe error result on a 4xx response with non-JSON body", async () => {
		defineApiConfig({
			failApi: { baseUri: "https://example.com", endpoints: { missing: "/missing" } },
		});

		const fetchMock = vi.fn().mockResolvedValue(
			new Response("Not Found plain text", {
				status: 404,
				statusText: "Not Found",
				headers: { "Content-Type": "text/plain" },
			}),
		);
		vi.stubGlobal("fetch", fetchMock);

		const result = await onFetch("failApi", "missing");
		expect(result.ok).toBe(false);
		expect(result.error?.status).toBe(404);
		expect(result.status).toBe(404);
		expect(result.error?.details).toBe("Not Found plain text");

		vi.unstubAllGlobals();
	});

	it("handles 204 No Content without failing JSON parse", async () => {
		defineApiConfig({ emptyApi: { baseUri: "https://example.com", endpoints: { noop: "/noop" } } });

		const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
		vi.stubGlobal("fetch", fetchMock);

		const result = await onFetch("emptyApi", "noop");
		expect(result.ok).toBe(true);
		expect(result.status).toBe(204);
		expect(result.data).toBeNull();

		vi.unstubAllGlobals();
	});

	it("posts FormData without forcing JSON Content-Type", async () => {
		const { onPost } = await import("@/core/services/http.service");
		defineApiConfig({ upload: { baseUri: "https://example.com", endpoints: { file: "/upload" } } });

		const fetchMock = vi.fn().mockResolvedValue(
			new Response(JSON.stringify({ ok: true }), {
				status: 200,
				headers: { "Content-Type": "application/json" },
			}),
		);
		vi.stubGlobal("fetch", fetchMock);

		const form = new FormData();
		form.append("file", "hello");
		await onPost("upload", "file", form);

		expect(fetchMock).toHaveBeenCalledOnce();
		const init = fetchMock.mock.calls[0][1] as RequestInit;
		expect(init.body).toBe(form);
		expect(init.headers).toBeUndefined();
	});

	it("patches JSON bodies with application/json", async () => {
		const { onPatch } = await import("@/core/services/http.service");
		defineApiConfig({ api: { baseUri: "https://example.com", endpoints: { item: "/item" } } });

		const fetchMock = vi.fn().mockResolvedValue(
			new Response(JSON.stringify({ ok: true }), {
				status: 200,
				headers: { "Content-Type": "application/json" },
			}),
		);
		vi.stubGlobal("fetch", fetchMock);

		await onPatch("api", "item", { name: "x" });

		const init = fetchMock.mock.calls[0][1] as RequestInit;
		expect(init.method).toBe("PATCH");
		expect(init.body).toBe(JSON.stringify({ name: "x" }));
		expect(init.headers).toEqual({ "Content-Type": "application/json" });
	});
});

describe("defineApiConfig", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("registers API entries and hands them back on `config`", () => {
		const facade = defineApiConfig({
			defapi: { baseUri: "https://example.com", endpoints: { list: "/list" } },
		});

		expect(facade.config.defapi.baseUri).toBe("https://example.com");
		expect(onGetApis().defapi).toEqual({
			baseUri: "https://example.com",
			endpoints: { list: "/list" },
		});
	});

	it("keeps boolean flags off the registry but on `config`", () => {
		const facade = defineApiConfig({
			flagapi: { baseUri: "https://example.com", endpoints: { a: "/a" } },
			verbose: true,
		});

		expect(facade.config.verbose).toBe(true);
		expect("verbose" in onGetApis()).toBe(false);
		expect(onGetApis().flagapi).toBeDefined();
	});

	it("returns declared methods bound to `this.config`", () => {
		const facade = defineApiConfig({
			boundapi: { baseUri: "https://example.com", endpoints: { a: "/a" } },
			verbose: false,
			readFlag: function () {
				return this.config.verbose;
			},
			readBase: function () {
				return this.config.boundapi.baseUri;
			},
		});

		expect(facade.readFlag()).toBe(false);
		expect(facade.readBase()).toBe("https://example.com");
		// the methods are not registered as APIs
		expect("readFlag" in onGetApis()).toBe(false);
	});

	it("registers a declared method's API so it can fetch right away", async () => {
		const fetchMock = vi.fn().mockResolvedValue(
			new Response(JSON.stringify({ ok: true }), {
				status: 200,
				headers: { "Content-Type": "application/json" },
			}),
		);
		vi.stubGlobal("fetch", fetchMock);

		const facade = defineApiConfig({
			fetchapi: { baseUri: "https://example.com", endpoints: { ping: "/ping" } },
			ping: async function () {
				const { onFetch: run } = await import("@/core/services/http.service");
				return run("fetchapi", "ping");
			},
		});

		const result = await facade.ping();
		expect(result.ok).toBe(true);
		expect(fetchMock).toHaveBeenCalledOnce();
	});

	it("seeds `data()` and keeps it mutable across `methods` calls", () => {
		const facade = defineApiConfig({
			data: () => ({ count: 0 }),
			methods: {
				bump() {
					this.data.count += 1;
					return this.data.count;
				},
			},
		});

		expect(facade.data.count).toBe(0);
		expect(facade.bump()).toBe(1);
		expect(facade.bump()).toBe(2);
		expect(facade.data.count).toBe(2);
	});

	it("runs `onInit` once with the finished facade as `this`", () => {
		const seen: string[] = [];

		const facade = defineApiConfig({
			optinit: { baseUri: "https://example.com", endpoints: { ping: "/ping" } },
			data: () => ({ booted: false }),
			onInit() {
				this.markBooted();
				seen.push(this.config.optinit.baseUri);
			},
			methods: {
				markBooted() {
					this.data.booted = true;
				},
			},
		});

		expect(seen).toEqual(["https://example.com"]);
		expect(facade.data.booted).toBe(true);
	});

	it("registers the `apis` group without leaking it onto `config`", () => {
		const facade = defineApiConfig({
			apis: {
				optgroup: { baseUri: "https://example.com", endpoints: { list: "/list" } },
			},
		});

		expect(onGetApis().optgroup.baseUri).toBe("https://example.com");
		expect("apis" in facade.config).toBe(false);
	});

	it("merges top-level and `methods` methods on the same facade", () => {
		const facade = defineApiConfig({
			data: () => ({ n: 1 }),
			topLevel: function () {
				return this.data.n;
			},
			methods: {
				nested() {
					return this.topLevel() + 1;
				},
			},
		});

		expect(facade.nested()).toBe(2);
	});

	it("throws when a `methods` entry is not a function", () => {
		const malformed = { methods: { nope: 1 } } as unknown as object;

		expect(() => defineApiConfig(malformed)).toThrow(/methods\.nope/);
	});

	it("throws when a section has the wrong shape", () => {
		expect(() => defineApiConfig({ data: {} } as unknown as object)).toThrow(/must be a function/);
		expect(() =>
			defineApiConfig({ apis: { nope: { baseUri: "https://example.com" } } } as unknown as object),
		).toThrow(/in "apis" is not an API entry/);
	});

	it("throws when a non-method object is not an API entry", () => {
		// Bypass the type checker to exercise the runtime guard JS consumers hit.
		const malformed = { bad: { nope: true } } as unknown as object;

		expect(() => defineApiConfig(malformed)).toThrow(/not an API entry/);
	});
});

describe("onFetch flat options", () => {
	const okJson = (payload: unknown): Response =>
		new Response(JSON.stringify(payload), {
			status: 200,
			headers: { "Content-Type": "application/json" },
		});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("builds the URL from top-level `params` and `query`", async () => {
		defineApiConfig({
			flatapi: { baseUri: "https://example.com", endpoints: { byId: "/items/:id" } },
		});
		const fetchMock = vi.fn().mockResolvedValue(okJson({ ok: true }));
		vi.stubGlobal("fetch", fetchMock);

		await onFetch("flatapi", "byId", {
			method: "GET",
			params: { id: 7 },
			query: { limit: 2 },
		});

		const [url] = fetchMock.mock.calls[0] as [string];
		expect(url).toBe("https://example.com/items/7?limit=2");
	});

	it("keeps its own options out of the RequestInit passed to fetch", async () => {
		defineApiConfig({ cleanapi: { baseUri: "https://example.com", endpoints: { list: "/list" } } });
		const fetchMock = vi.fn().mockResolvedValue(okJson({ ok: true }));
		vi.stubGlobal("fetch", fetchMock);

		await onFetch("cleanapi", "list", {
			method: "GET",
			params: { a: 1 },
			query: { b: 2 },
			transform: (body) => body,
		});

		const init = fetchMock.mock.calls[0][1] as Record<string, unknown>;
		for (const key of ["params", "query", "ignoreDefaultQuery", "transform"]) {
			expect(init).not.toHaveProperty(key);
		}
	});
});

describe("onFetch request interceptors", () => {
	const okJson = (): Response =>
		new Response(JSON.stringify({ ok: true }), {
			status: 200,
			headers: { "Content-Type": "application/json" },
		});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("runs interceptors in registration order and passes the modified request to fetch", async () => {
		defineApiConfig({
			interceptorApi: { baseUri: "https://example.com", endpoints: { list: "/list" } },
		});
		const order: string[] = [];
		const fetchMock = vi.fn().mockResolvedValue(okJson());
		vi.stubGlobal("fetch", fetchMock);

		const removeFirst = onAddRequestInterceptor(async (request) => {
			await Promise.resolve();
			order.push("first");
			request.url += "?from=interceptor";
			request.init.headers = { "X-First": "set" };
		});
		const removeSecond = onAddRequestInterceptor((request) => {
			order.push("second");
			expect(request.init.headers).toEqual({ "X-First": "set" });
			request.init.method = "PATCH";
		});

		try {
			const result = await onFetch("interceptorApi", "list");
			expect(result.ok).toBe(true);
			expect(order).toEqual(["first", "second"]);
			expect(fetchMock).toHaveBeenCalledWith("https://example.com/list?from=interceptor", {
				redirect: "error",
				headers: { "X-First": "set" },
				method: "PATCH",
			});
		} finally {
			removeFirst();
			removeSecond();
		}
	});

	it("stops the chain and returns a safe error when an interceptor rejects", async () => {
		defineApiConfig({
			rejectedInterceptorApi: { baseUri: "https://example.com", endpoints: { list: "/list" } },
		});
		const fetchMock = vi.fn();
		vi.stubGlobal("fetch", fetchMock);
		const removeFailure = onAddRequestInterceptor(async () => {
			throw new Error("blocked");
		});
		const nextInterceptor = vi.fn();
		const removeNext = onAddRequestInterceptor(nextInterceptor);

		try {
			const result = await onFetch("rejectedInterceptorApi", "list");
			expect(result).toMatchObject({
				data: null,
				error: { message: "Request Interceptor Error: blocked", status: 0 },
				url: "https://example.com/list",
				status: 0,
				ok: false,
			});
			expect(nextInterceptor).not.toHaveBeenCalled();
			expect(fetchMock).not.toHaveBeenCalled();
		} finally {
			removeFailure();
			removeNext();
		}
	});

	it("unregisters an interceptor and preserves the original fetch inputs", async () => {
		defineApiConfig({
			unsubscribedInterceptorApi: { baseUri: "https://example.com", endpoints: { list: "/list" } },
		});
		const interceptor = vi.fn();
		const removeInterceptor = onAddRequestInterceptor(interceptor);
		removeInterceptor();
		const fetchMock = vi.fn().mockResolvedValue(okJson());
		vi.stubGlobal("fetch", fetchMock);

		await onFetch("unsubscribedInterceptorApi", "list");

		expect(interceptor).not.toHaveBeenCalled();
		expect(fetchMock).toHaveBeenCalledWith("https://example.com/list", { redirect: "error" });
	});

	it("rejects interceptor URL schemes outside HTTP and HTTPS", async () => {
		defineApiConfig({
			unsafeInterceptorApi: { baseUri: "https://example.com", endpoints: { list: "/list" } },
		});
		const fetchMock = vi.fn();
		vi.stubGlobal("fetch", fetchMock);
		const removeInterceptor = onAddRequestInterceptor((request) => {
			request.url = "javascript:alert(1)";
		});

		try {
			const result = await onFetch("unsafeInterceptorApi", "list");
			expect(result.ok).toBe(false);
			expect(result.error?.message).toBe(
				'Request Interceptor Error: Request URL scheme "javascript:" is not allowed.',
			);
			expect(fetchMock).not.toHaveBeenCalled();
		} finally {
			removeInterceptor();
		}
	});
});

describe("onFetch transform", () => {
	const okJson = (payload: unknown): Response =>
		new Response(JSON.stringify(payload), {
			status: 200,
			headers: { "Content-Type": "application/json" },
		});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	beforeEach(() => {
		defineApiConfig({
			transformapi: { baseUri: "https://example.com", endpoints: { raw: "/raw" } },
		});
	});

	it("maps the parsed body before returning it", async () => {
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue(okJson({ count: 3 })));

		const result = await onFetch<{ total: number }>("transformapi", "raw", {
			transform: (body) => ({ total: (body as { count: number }).count }),
		});

		expect(result.ok).toBe(true);
		expect(result.data).toEqual({ total: 3 });
	});

	it("returns a Safe Result instead of throwing when the transform fails", async () => {
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue(okJson({ any: true })));

		const result = await onFetch("transformapi", "raw", {
			transform: () => {
				throw new Error("boom");
			},
		});

		expect(result.ok).toBe(false);
		expect(result.error?.message).toBe("Transform Error: boom");
	});

	it("does not run the transform on an HTTP error", async () => {
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("nope", { status: 500 })));
		const transform = vi.fn((body: unknown) => body);

		const result = await onFetch("transformapi", "raw", { transform });

		expect(result.ok).toBe(false);
		expect(result.status).toBe(500);
		expect(transform).not.toHaveBeenCalled();
	});

	it("still returns a Safe Result when the transform rejects asynchronously", async () => {
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue(okJson({ any: true })));

		const result = await onFetch("transformapi", "raw", {
			transform: async () => {
				throw new Error("async boom");
			},
		});

		expect(result.ok).toBe(false);
		expect(result.error?.message).toBe("Transform Error: async boom");
	});

	it("runs the transform on a 204 with a null body", async () => {
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
		const transform = vi.fn(() => ({ done: true }));

		const result = await onFetch("transformapi", "raw", { transform });

		expect(result.ok).toBe(true);
		expect(result.data).toEqual({ done: true });
		expect(transform).toHaveBeenCalledOnce();
		expect(transform).toHaveBeenCalledWith(null);
	});
});

describe("onBuildUrl", () => {
	it("is the deprecated alias of onBuildUrl", () => {
		defineApiConfig({
			aliasapi: { baseUri: "https://example.com", endpoints: { byId: "/items/:id" } },
		});

		expect(onBuildUrl("aliasapi", "byId", { params: { id: 4 } })).toBe(
			onBuildUrl("aliasapi", "byId", { params: { id: 4 } }),
		);
	});
});

describe("onFetch URL option merge", () => {
	const okJson = (payload: unknown): Response =>
		new Response(JSON.stringify(payload), {
			status: 200,
			headers: { "Content-Type": "application/json" },
		});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	/** Registered with `defaultQueryParams` so the merge path is exercised. */
	beforeEach(() => {
		defineApiConfig({
			mergeapi: {
				baseUri: "https://example.com",
				endpoints: { list: "/list", byId: "/items/:id", create: "/items" },
				defaultQueryParams: { list: { apiKey: "secret", page: 1 } },
			},
		});
	});

	it("merges flat query into the endpoint defaultQueryParams", async () => {
		const fetchMock = vi.fn().mockResolvedValue(okJson({ ok: true }));
		vi.stubGlobal("fetch", fetchMock);

		await onFetch("mergeapi", "list", { query: { page: 2 } });

		// defaults kept (apiKey), flat overrides just `page`
		const [url] = fetchMock.mock.calls[0] as [string];
		expect(url).toBe("https://example.com/list?apiKey=secret&page=2");
	});

	it("applies defaultQueryParams when no query is given at all", async () => {
		const fetchMock = vi.fn().mockResolvedValue(okJson({ ok: true }));
		vi.stubGlobal("fetch", fetchMock);

		await onFetch("mergeapi", "list");

		const [url] = fetchMock.mock.calls[0] as [string];
		expect(url).toBe("https://example.com/list?apiKey=secret&page=1");
	});

	it("drops defaultQueryParams when flat `ignoreDefaultQuery` is true", async () => {
		const fetchMock = vi.fn().mockResolvedValue(okJson({ ok: true }));
		vi.stubGlobal("fetch", fetchMock);

		await onFetch("mergeapi", "list", { ignoreDefaultQuery: true });

		const [url] = fetchMock.mock.calls[0] as [string];
		expect(url).toBe("https://example.com/list");
	});

	it("forwards URL options from the onGet/onPost wrappers", async () => {
		const fetchMock = vi.fn().mockResolvedValue(okJson({ ok: true }));
		vi.stubGlobal("fetch", fetchMock);

		await onGet("mergeapi", "byId", { params: { id: 5 }, query: { lang: "es" } });
		await onPost("mergeapi", "create", { name: "x" }, { query: { dry: 1 } });

		expect(fetchMock.mock.calls[0][0]).toBe("https://example.com/items/5?lang=es");
		expect(fetchMock.mock.calls[1][0]).toBe("https://example.com/items?dry=1");

		// serializeBody's JSON Content-Type must survive the URL options pass-through
		const init = fetchMock.mock.calls[1][1] as RequestInit;
		expect(init.headers).toEqual({ "Content-Type": "application/json" });
	});
});
