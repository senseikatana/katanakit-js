import { describe, expect, it, vi } from "vitest";

import type { CurrencyRateSnapshot, ICurrencyRateProvider, SafeResult } from "@/types/index.js";

type LatestPayload = { base: string; date: string; rates: Record<string, number> };

vi.mock("@/core/services/http.service.js", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/core/services/http.service.js")>();
	return { ...actual, onGet: vi.fn() };
});

const { onGet } = await import("@/core/services/http.service.js");

import {
	onConvertCurrency,
	onCurrencyConverter,
	onGetExchangeRate,
	onRefreshExchangeRates,
	onSubscribeRates,
} from "@/infrastructure/currency/currency.service.js";
import { FrankfurterCurrencyProvider } from "@/infrastructure/currency/frankfurter.service.js";

function okRates(
	data: Partial<LatestPayload> = {},
): SafeResult<LatestPayload> {
	return {
		data: { base: "USD", date: "2026-10-16", rates: { EUR: 0.9 }, ...data },
		error: null,
		ok: true,
	};
}

describe("FrankfurterCurrencyProvider.fetchRates", () => {
	it("returns a validated snapshot on a successful response", async () => {
		const provider = FrankfurterCurrencyProvider.create({ baseUri: "https://frank.test/1" });
		vi.mocked(onGet).mockResolvedValueOnce(okRates());

		const result = await provider.fetchRates("USD");

		expect(result).toEqual({
			data: { base: "USD", date: "2026-10-16", rates: { EUR: 0.9 } },
			error: null,
			ok: true,
		});
		expect(onGet).toHaveBeenCalledWith("frankfurter:https://frank.test/1", "latest", {
			query: { from: "USD", to: undefined },
		});
	});

	it("asks for the requested quote subset", async () => {
		const provider = FrankfurterCurrencyProvider.create({ baseUri: "https://frank.test/2" });
		vi.mocked(onGet).mockResolvedValueOnce(okRates());

		await provider.fetchRates("EUR", ["USD", "GBP"]);

		expect(onGet).toHaveBeenCalledWith("frankfurter:https://frank.test/2", "latest", {
			query: { from: "EUR", to: "USD,GBP" },
		});
	});

	it("propagates a failed request as a failed Safe Result", async () => {
		const provider = FrankfurterCurrencyProvider.create({ baseUri: "https://frank.test/3" });
		vi.mocked(onGet).mockResolvedValueOnce({
			data: null,
			error: { message: "boom", status: 500 },
			ok: false,
		});

		const result = await provider.fetchRates("USD");

		expect(result.ok).toBe(false);
		if (!result.ok) {
			expect(result.error.status).toBe(500);
			expect(result.error.message).toMatch(/Frankfurter rates request failed: boom/);
		}
	});

	it("rejects a payload that does not match the snapshot schema", async () => {
		const provider = FrankfurterCurrencyProvider.create({ baseUri: "https://frank.test/4" });
		vi.mocked(onGet).mockResolvedValueOnce(
			okRates({ date: "not-a-date", rates: { EUR: "0.9" as unknown as number } }),
		);

		const result = await provider.fetchRates("USD");

		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error.status).toBe(502);
	});
});

describe("infrastructure composition (onCurrencyConverter)", () => {
	it("is idempotent and returns the shared singleton", () => {
		expect(onCurrencyConverter()).toBe(onCurrencyConverter());
	});

	it("wires the default Frankfurter provider when none is set", () => {
		const service = onCurrencyConverter();

		expect(service.hasProvider()).toBe(true);
	});

	it("keeps an injected provider and never replaces it", async () => {
		const fake: ICurrencyRateProvider = {
			fetchRates: vi.fn(async () => ({
				data: { base: "USD", date: "2026-10-16", rates: { EUR: 0.9 } } satisfies CurrencyRateSnapshot,
				error: null,
				ok: true,
			})),
		};

		onCurrencyConverter({ provider: fake });
		const rate = await onGetExchangeRate("USD", "EUR");

		expect(rate).toEqual({ data: 0.9, error: null, ok: true });
		expect(fake.fetchRates).toHaveBeenCalledTimes(1);
	});

	it("serves conversions from the cache within the ttl", async () => {
		const fake: ICurrencyRateProvider = {
			fetchRates: vi.fn(async () => ({
				data: { base: "USD", date: "2026-10-16", rates: { EUR: 0.9 } } satisfies CurrencyRateSnapshot,
				error: null,
				ok: true,
			})),
		};

		onCurrencyConverter({ provider: fake, ttlMs: 60_000 });

		const first = await onConvertCurrency({ amount: 100, from: "USD", to: "EUR" });
		const second = await onConvertCurrency({ amount: 200, from: "USD", to: "EUR" });

		expect(first.ok && first.data.converted).toBe(90);
		expect(second.ok && second.data.converted).toBe(180);
		expect(fake.fetchRates).toHaveBeenCalledTimes(1);
	});

	it("notifies subscribers only while they are subscribed", async () => {
		const fake: ICurrencyRateProvider = {
			fetchRates: vi.fn(async () => ({
				data: { base: "USD", date: "2026-10-16", rates: { EUR: 0.9 } } satisfies CurrencyRateSnapshot,
				error: null,
				ok: true,
			})),
		};
		onCurrencyConverter({ provider: fake });

		const onRatesUpdate = vi.fn();
		const off = onSubscribeRates({ onRatesUpdate });

		await onRefreshExchangeRates();
		off();
		await onRefreshExchangeRates();

		expect(onRatesUpdate).toHaveBeenCalledTimes(1);
	});
});