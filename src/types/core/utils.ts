/** Contract of the data utilities. */
export interface IDataUtils {
	onUnique<T>(array: T[]): T[];
	onChunk<T>(array: T[], size: number): T[][];
	onGroupBy<T>(array: T[], key: keyof T | ((item: T) => string)): Record<string, T[]>;
	onIsObject(item: unknown): item is Record<string, unknown>;
	onDeepClone<T>(value: T): T;
	onDeepMerge<T extends Record<string, unknown>>(target: T, source: Record<string, unknown>): T;
	onPick<T extends object, K extends keyof T>(obj: T, keys: K[]): Pick<T, K>;
	onOmit<T extends object, K extends keyof T>(obj: T, keys: K[]): Omit<T, K>;
}

/** Contract of the system utilities. */
export interface ISystemUtils {
	onSleep(ms: number): Promise<void>;
	onRetry<T>(fn: () => Promise<T>, retries?: number, delayMs?: number): Promise<T>;
	onCopyToClipboard(text: string): Promise<boolean>;
	onGetUrlParams(urlString: string): Record<string, string>;
	onRound(value: string | number, decimals?: number): number;
	onAverage(numbers: number[]): number;
}

/** Contract of the app utilities facade. */
export interface IAppUtils {
	readonly data: IDataUtils;
	readonly system: ISystemUtils;
}
