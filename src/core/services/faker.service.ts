import type { FakeVehicle } from "@/types/index.js";

// ============================================================
// Faker facade — generic fake data for tests, seeds and forms.
// `@faker-js/faker` is an OPTIONAL peer dependency: it loads through
// dynamic `import()` on first call, so it never enters the initial
// bundle and consumers who don't use it don't install it.
// ============================================================

type FakerModule = typeof import("@faker-js/faker");
type Faker = FakerModule["faker"];

/**
 * FakerService — generic fake data for tests, seeds and forms.
 *
 * Applies the **Singleton** pattern (one shared instance via
 * {@link FakerService.getInstance}) and the **Facade** pattern: each public
 * method hides the lazy `@faker-js/faker` load behind one call. The optional
 * peer dependency is imported through dynamic `import()` on first use, so it
 * never enters the initial bundle and consumers who don't use it don't
 * install it.
 *
 * Every public method uses the `use*` prefix per `CONTRIBUTING.md`; the
 * module level `onFake*` functions below are thin wrappers kept for
 * call-site ergonomics.
 *
 * @example
 * ```ts
 * import { fakeSeed, fakeUuid } from "katanakit-js";
 *
 * const seed = await fakeSeed(); // random, but loggable/replayable
 * await fakeSeed(seed);          // replays the same sequence
 * await fakeUuid();
 * ```
 */
export class FakerService {
	private static instance: FakerService;

	/** Cached lazy faker instance (reset on failure so a later call can retry). */
	private fakerPromise: Promise<Faker> | null = null;

	/** Private constructor — enforce Singleton. */
	private constructor() {}

	/** Returns the shared instance (Singleton). */
	static getInstance(): FakerService {
		if (!FakerService.instance) {
			FakerService.instance = new FakerService();
		}
		return FakerService.instance;
	}

	/** Loads faker on first use, or rejects with an actionable install error. */
	private async load(): Promise<Faker> {
		if (!this.fakerPromise) {
			this.fakerPromise = import("@faker-js/faker")
				.then((module) => module.faker)
				.catch((error: unknown) => {
					this.fakerPromise = null;
					throw new Error(
						'[Faker] The optional peer dependency "@faker-js/faker" is not installed. Run "bun add @faker-js/faker" (or "npm install @faker-js/faker").',
						{ cause: error },
					);
				});
		}
		return this.fakerPromise;
	}

	/**
	 * Seeds the faker instance for reproducible output, or rolls a new random seed.
	 *
	 * The sequence depends on the seed, the number of calls made since it was set
	 * and the faker major version — keep the call order stable for stable output.
	 *
	 * @param seed - Optional numeric seed. Omit it to generate a fresh random seed
	 * (log the returned value and pass it back later to replay the exact run).
	 * @returns The seed that was set.
	 *
	 * @example
	 * ```ts
	 * import { fakeSeed, fakeUuid } from "katanakit-js";
	 *
	 * const seed = await fakeSeed(); // random, but loggable/replayable
	 * await fakeSeed(seed);          // replays the same sequence
	 * await fakeUuid();
	 * ```
	 */
	async fakeSeed(seed?: number): Promise<number> {
		const faker = await this.load();
		return seed === undefined ? faker.seed() : faker.seed(seed);
	}

	/**
	 * Pins the reference date faker uses for relative date helpers, so
	 * date-dependent output stays reproducible next to {@link fakeSeed}.
	 *
	 * @param refDate - Static date (`Date`, ISO string or epoch ms) or a factory
	 * returning a fresh `Date` on every call. Omit it to reset to the current time.
	 * @returns The reference date now in effect.
	 *
	 * @example
	 * ```ts
	 * import { fakeSeed, fakeSetDefaultRefDate, fakeDate } from "katanakit-js";
	 *
	 * await fakeSeed(42);
	 * await fakeSetDefaultRefDate("2026-01-01");
	 * await fakeDate(); // reproducible between 1970-01-01 and 2026-01-01
	 * ```
	 */
	async fakeSetDefaultRefDate(refDate?: Date | number | string | (() => Date)): Promise<Date> {
		const faker = await this.load();
		faker.setDefaultRefDate(refDate);
		return faker.defaultRefDate();
	}

	/**
	 * Generates a v4 UUID.
	 *
	 * @returns A random UUID string.
	 *
	 * @example
	 * ```ts
	 * const id = await fakeUuid();
	 * ```
	 */
	async fakeUuid(): Promise<string> {
		const faker = await this.load();
		return faker.string.uuid();
	}

	/**
	 * Generates a fake email address.
	 *
	 * @returns An email address.
	 */
	async fakeEmail(): Promise<string> {
		const faker = await this.load();
		return faker.internet.email();
	}

	/**
	 * Generates a fake full name.
	 *
	 * @returns A full name, e.g. `"Ada Lovelace"`.
	 */
	async fakeFullName(): Promise<string> {
		const faker = await this.load();
		return faker.person.fullName();
	}

	/**
	 * Generates a fake first name.
	 *
	 * @returns A first name.
	 */
	async fakeFirstName(): Promise<string> {
		const faker = await this.load();
		return faker.person.firstName();
	}

	/**
	 * Generates a fake last name.
	 *
	 * @returns A last name.
	 */
	async fakeLastName(): Promise<string> {
		const faker = await this.load();
		return faker.person.lastName();
	}

	/**
	 * Generates a fake phone number.
	 *
	 * @returns A phone number string.
	 */
	async fakePhone(): Promise<string> {
		const faker = await this.load();
		return faker.phone.number();
	}

	/**
	 * Generates a fake company name.
	 *
	 * @returns A company name.
	 */
	async fakeCompanyName(): Promise<string> {
		const faker = await this.load();
		return faker.company.name();
	}

	/**
	 * Generates a fake URL.
	 *
	 * @returns An absolute URL.
	 */
	async fakeUrl(): Promise<string> {
		const faker = await this.load();
		return faker.internet.url();
	}

	/**
	 * Generates lorem-ipsum text.
	 *
	 * @param words - Number of words (default: `12`).
	 * @returns A space-separated string of words.
	 */
	async fakeText(words = 12): Promise<string> {
		const faker = await this.load();
		return faker.lorem.words(words);
	}

	/**
	 * Generates an integer within an inclusive range.
	 *
	 * @param min - Lower bound (default: `0`).
	 * @param max - Upper bound (default: `100`).
	 * @returns A random integer between `min` and `max`.
	 *
	 * @example
	 * ```ts
	 * const age = await fakeNumber(18, 65);
	 * ```
	 */
	async fakeNumber(min = 0, max = 100): Promise<number> {
		const faker = await this.load();
		return faker.number.int({ max, min });
	}

	/**
	 * Generates a random boolean.
	 *
	 * @returns `true` or `false`.
	 */
	async fakeBoolean(): Promise<boolean> {
		const faker = await this.load();
		return faker.datatype.boolean();
	}

	/**
	 * Generates a random date within an optional range.
	 *
	 * @param from - Lower bound (default: `1970-01-01`).
	 * @param to - Upper bound (default: faker's reference date, see
	 * {@link fakeSetDefaultRefDate} — the current time when unset).
	 * @returns A `Date` instance.
	 *
	 * @example
	 * ```ts
	 * const hiredAt = await fakeDate(new Date("2020-01-01"), new Date("2025-12-31"));
	 * ```
	 */
	async fakeDate(from?: Date | number | string, to?: Date | number | string): Promise<Date> {
		const faker = await this.load();
		return faker.date.between({
			from: from ?? "1970-01-01",
			to: to ?? faker.defaultRefDate(),
		});
	}

	/**
	 * Generates a generic fake vehicle (brand, model, type, fuel, color, vin, plate).
	 *
	 * @returns A {@link FakeVehicle} object.
	 *
	 * @example
	 * ```ts
	 * const vehicle = await fakeVehicle();
	 * // { brand: "Jeep", model: "Wrangler", plate: "HJ47FNP", ... }
	 * ```
	 */
	async fakeVehicle(): Promise<FakeVehicle> {
		const faker = await this.load();
		return {
			brand: faker.vehicle.manufacturer(),
			color: faker.vehicle.color(),
			fuel: faker.vehicle.fuel(),
			model: faker.vehicle.model(),
			plate: faker.vehicle.vrm(),
			type: faker.vehicle.type(),
			vin: faker.vehicle.vin(),
		};
	}

	/**
	 * Builds an array of fake items from a factory (sync or async).
	 *
	 * @typeParam T - Item type produced by the factory.
	 * @param factory - Called once per item; receives the zero-based index.
	 * @param count - Number of items to generate (non-negative integer).
	 * @returns A promise resolving to the generated array.
	 *
	 * @example
	 * ```ts
	 * const vehicles = await fakeList(() => fakeVehicle(), 5);
	 * const relations = await fakeList((index) => ({ user: users[index % users.length] }), 10);
	 * ```
	 */
	async fakeList<T>(factory: (index: number) => T | Promise<T>, count: number): Promise<T[]> {
		if (!Number.isInteger(count) || count < 0) {
			throw new Error("[Faker] count must be a non-negative integer.");
		}
		return Promise.all(Array.from({ length: count }, (_, index) => factory(index)));
	}
}

export async function onFakeSeed(seed?: number): Promise<number> {
	return FakerService.getInstance().fakeSeed(seed);
}

export async function onFakeSetDefaultRefDate(
	refDate?: Date | number | string | (() => Date),
): Promise<Date> {
	return FakerService.getInstance().fakeSetDefaultRefDate(refDate);
}

export async function onFakeUuid(): Promise<string> {
	return FakerService.getInstance().fakeUuid();
}

export async function onFakeEmail(): Promise<string> {
	return FakerService.getInstance().fakeEmail();
}

export async function onFakeFullName(): Promise<string> {
	return FakerService.getInstance().fakeFullName();
}

export async function onFakeFirstName(): Promise<string> {
	return FakerService.getInstance().fakeFirstName();
}

export async function onFakeLastName(): Promise<string> {
	return FakerService.getInstance().fakeLastName();
}

export async function onFakePhone(): Promise<string> {
	return FakerService.getInstance().fakePhone();
}

export async function onFakeCompanyName(): Promise<string> {
	return FakerService.getInstance().fakeCompanyName();
}

export async function onFakeUrl(): Promise<string> {
	return FakerService.getInstance().fakeUrl();
}

export async function onFakeText(words = 12): Promise<string> {
	return FakerService.getInstance().fakeText(words);
}

export async function onFakeNumber(min = 0, max = 100): Promise<number> {
	return FakerService.getInstance().fakeNumber(min, max);
}

export async function onFakeBoolean(): Promise<boolean> {
	return FakerService.getInstance().fakeBoolean();
}

export async function onFakeDate(
	from?: Date | number | string,
	to?: Date | number | string,
): Promise<Date> {
	return FakerService.getInstance().fakeDate(from, to);
}

export async function onFakeVehicle(): Promise<FakeVehicle> {
	return FakerService.getInstance().fakeVehicle();
}

export async function onFakeList<T>(
	factory: (index: number) => T | Promise<T>,
	count: number,
): Promise<T[]> {
	return FakerService.getInstance().fakeList(factory, count);
}
