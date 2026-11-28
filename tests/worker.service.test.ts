// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
	onCreatePool,
	onHasWorker,
	onRun,
	onRunPool,
	onTerminate,
	onTerminateAll,
	onWorkerKeys,
} from "@/infrastructure/worker/worker.service";

interface FakeWorkerInstance {
	url: string | URL;
	onmessage: ((event: MessageEvent) => void) | null;
	onerror: ((event: ErrorEvent) => void) | null;
	onmessageerror: (() => void) | null;
	messageListeners: Array<(event: MessageEvent) => void>;
	errorListeners: Array<(event: ErrorEvent) => void>;
	lastMessage: unknown;
	terminated: boolean;
	emit: (data: unknown) => void;
	emitError: (event: Partial<Event>) => void;
}

function installFakeWorker(): {
	instances: FakeWorkerInstance[];
	revokedUrls: string[];
} {
	const instances: FakeWorkerInstance[] = [];
	const revokedUrls: string[] = [];

	const originalCreateObjectURL = URL.createObjectURL;
	const originalRevokeObjectURL = URL.revokeObjectURL;

	URL.createObjectURL = vi.fn((_blob: Blob) => `blob:fake-${instances.length}`) as typeof URL.createObjectURL;
	URL.revokeObjectURL = vi.fn((url: string) => revokedUrls.push(url)) as typeof URL.revokeObjectURL;

	class FakeWorker {
		onmessage: ((event: MessageEvent) => void) | null = null;
		onerror: ((event: ErrorEvent) => void) | null = null;
		onmessageerror: (() => void) | null = null;
		messageListeners: Array<(event: MessageEvent) => void> = [];
		errorListeners: Array<(event: ErrorEvent) => void> = [];
		lastMessage: unknown = null;
		terminated = false;

		constructor(public readonly url: string | URL) {
			instances.push(this);
		}

		postMessage(data: unknown) {
			this.lastMessage = data;
		}

		terminate() {
			this.terminated = true;
		}

		addEventListener(type: string, listener: (event: MessageEvent | ErrorEvent) => void) {
			if (type === "message") this.messageListeners.push(listener as (event: MessageEvent) => void);
			if (type === "error") this.errorListeners.push(listener as (event: ErrorEvent) => void);
		}

		removeEventListener(type: string, listener: (event: MessageEvent | ErrorEvent) => void) {
			if (type === "message") {
				this.messageListeners = this.messageListeners.filter((entry) => entry !== listener);
			}
			if (type === "error") {
				this.errorListeners = this.errorListeners.filter((entry) => entry !== listener);
			}
		}

		emit(data: unknown) {
			const event = { data } as MessageEvent;
			if (this.onmessage) this.onmessage(event);
			for (const listener of [...this.messageListeners]) listener(event);
		}

		emitError(error: { message: string }) {
			const event = { message: error.message } as ErrorEvent;
			if (this.onerror) this.onerror(event);
			for (const listener of [...this.errorListeners]) listener(event);
		}
	}

	vi.stubGlobal("Worker", FakeWorker);

	return {
		instances,
		revokedUrls,
		restore() {
			URL.createObjectURL = originalCreateObjectURL;
			URL.revokeObjectURL = originalRevokeObjectURL;
		},
	};
}

let fake: ReturnType<typeof installFakeWorker>;

beforeEach(() => {
	fake = installFakeWorker();
});

afterEach(() => {
	vi.unstubAllGlobals();
	onTerminateAll();
	fake.restore();
});

describe("onRun", () => {
	it("runs the function in a worker and resolves the payload", async () => {
		const workerFn = (value: number) => value * 2;
		const pending = onRun(workerFn, 21);

		expect(fake.instances).toHaveLength(1);
		expect(fake.instances[0].url.startsWith("blob:fake-")).toBe(true);
		expect(fake.instances[0].lastMessage).toBe(21);

		fake.instances[0].emit({ ok: true, payload: 42 });

		await expect(pending).resolves.toBe(42);
		expect(fake.instances[0].terminated).toBe(true);
		expect(fake.revokedUrls).toHaveLength(1);
	});

	it("rejects when the worker reports a failure", async () => {
		const pending = onRun((value: number) => value, 1);

		fake.instances[0].emit({ ok: false, error: "boom" });

		await expect(pending).rejects.toThrow("boom");
	});

	it("rejects on a worker script error", async () => {
		const pending = onRun((value: number) => value, 1);

		fake.instances[0].emitError({ message: "script crash" });

		await expect(pending).rejects.toThrow(/Worker error: script crash/);
	});

	it("falls back to the main thread when workers are unsupported", async () => {
		vi.stubGlobal("window", undefined);

		await expect(onRun((value: number) => value * 2, 21)).resolves.toBe(42);
		expect(fake.instances).toHaveLength(0);
	});
});

describe("worker pools", () => {
	it("creates a pool and runs a correlated task", async () => {
		onCreatePool("math", (value: number) => value * 10);
		expect(onHasWorker("math")).toBe(true);

		const pending = onRunPool("math", 5);
		const message = fake.instances[0].lastMessage as { __taskId: string; payload: number };
		expect(message.payload).toBe(5);

		fake.instances[0].emit({ __taskId: message.__taskId, ok: true, payload: 50 });

		await expect(pending).resolves.toBe(50);
		expect(fake.instances[0].terminated).toBe(false);
	});

	it("ignores responses for other task ids", async () => {
		onCreatePool("math", (value: number) => value * 10);

		const pending = onRunPool("math", 1);
		const firstMessage = fake.instances[0].lastMessage as { __taskId: string };
		const other = onRunPool("math", 2);
		const secondMessage = fake.instances[0].lastMessage as { __taskId: string };

		let settled = "none";
		void other.then(() => (settled = "other"));
		void pending.then((value) => (settled = `pending:${value}`));

		fake.instances[0].emit({ __taskId: "some-other-id", ok: true, payload: 999 });
		await Promise.resolve();
		expect(settled).toBe("none");

		fake.instances[0].emit({ __taskId: secondMessage.__taskId, ok: true, payload: 20 });
		await vi.waitFor(() => expect(settled).toBe("other"));

		fake.instances[0].emit({ __taskId: firstMessage.__taskId, ok: true, payload: 10 });
		await vi.waitFor(() => expect(settled).toBe("pending:10"));
	});

	it("rejects when the pool does not exist", async () => {
		await expect(onRunPool("missing", 1)).rejects.toThrow(/pool "missing" not found/);
	});

	it("terminates a pool and rejects in-flight tasks", async () => {
		onCreatePool("heavy", (value: number) => value);

		const pending = onRunPool("heavy", 1);
		onTerminate("heavy");

		await expect(pending).rejects.toThrow(/pool "heavy" was terminated/);
		expect(fake.instances[0].terminated).toBe(true);
		expect(onHasWorker("heavy")).toBe(false);
	});

	it("terminates every pool and lists keys", async () => {
		onCreatePool("a", (value: number) => value);
		onCreatePool("b", (value: number) => value);

		expect(onWorkerKeys().sort()).toEqual(["a", "b"]);

		onTerminateAll();
		expect(onWorkerKeys()).toEqual([]);
	});
});