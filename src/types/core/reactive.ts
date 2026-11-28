export type SignalListener<T> = (newValue: T, oldValue: T) => void;

export interface Subscribable<T> {
	onSubscribe: (listener: SignalListener<T>) => () => void;
}

export interface SignalGetter<T> extends Subscribable<T> {
	(): T;
}

export type SignalSetter<T> = (newValue: T | ((prev: T) => T)) => void;

export interface ToggleSignalSetter {
	onSet: (value: boolean) => void;
	onToggle: () => void;
}

/** Contract of the reactive facade. */
export interface IReactiveService {
	createSignal<T>(initialValue: T): [SignalGetter<T>, SignalSetter<T>];
	createEffect(
		callback: () => void | (() => void),
		signals?: Subscribable<unknown>[],
	): () => void;
	createMemo<T>(computation: () => T, signals?: Subscribable<unknown>[]): SignalGetter<T>;
	createToggle(initialValue?: boolean): [SignalGetter<boolean>, ToggleSignalSetter];
	createDebouncedSignal<T>(
		initialValue: T,
		delayMs?: number,
	): [SignalGetter<T>, SignalSetter<T> & { onCancel: () => void }];
	createBatch(): (callback: () => void) => void;
}
