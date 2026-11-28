/** Contract for a crypto strategy. */
export interface ICryptoStrategy {
	hash(plainText: string, salt?: string): Promise<string>;
}

/** Contract for a UUID strategy. */
export interface IUuidStrategy {
	generate(): string;
}
