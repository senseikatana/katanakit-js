import type { z } from "zod";

import { LazyLoaderEntrySchema } from "@/schemas/core.schema.js";

/** Target can be either an HTMLElement reference or a CSS selector string. */
export type ObserverTarget = HTMLElement | string;

/** Callback invoked when an observed element enters the viewport. */
export type ObserverCallback = (entry: IntersectionObserverEntry) => void;

/** Configuration for a registered IntersectionObserver. */
export interface ObserverConfig {
	callback: ObserverCallback;
	options: IntersectionObserverInit;
	autoUnobserve: boolean;
}

/** Internal registry entry storing an observer instance and its tracked targets. */
export interface ObserverEntry {
	config: ObserverConfig;
	observer: IntersectionObserver | null;
	targets: Set<HTMLElement>;
}

/** Internal registry entry for lazy loading configurations. */
export type LazyLoaderEntry = z.infer<typeof LazyLoaderEntrySchema>;

/** Contract of the DOM facade. */
export interface IDomService {
	onIsBrowser(): boolean;
	onGetRoot(): HTMLElement | null;
	onGetBody(): HTMLBodyElement | null;
	onGetElementById<T extends HTMLElement = HTMLElement>(id: string): T | null;
	onGetElementByClass<T extends HTMLElement = HTMLElement>(className: string): T | null;
	onQuerySelector<K extends keyof HTMLElementTagNameMap>(
		selector: K,
	): HTMLElementTagNameMap[K] | null;
	onQuerySelector<E extends Element = HTMLElement>(selector: string): E | null;
	onQuerySelectorAll<K extends keyof HTMLElementTagNameMap>(
		selector: K,
	): HTMLElementTagNameMap[K][];
	onQuerySelectorAll<E extends Element = HTMLElement>(selector: string): E[];
	onAddClass(target: Element | string, className: string): void;
	onRemoveClass(target: Element | string, className: string | string[]): void;
	onToggleClass(target: Element | string, className: string, force?: boolean): boolean | undefined;
	onHasClass(target: Element | string, className: string): boolean;
	onGetAttribute(target: Element | string, attr: string): string | null;
	onSetAttribute(target: Element | string, attr: string, value: string): void;
	onRemoveAttribute(target: Element | string, attr: string): void;
	onGetDataAttribute(target: HTMLElement | string, key: string): string | undefined;
	onSetDataAttribute(target: HTMLElement | string, key: string, value: string): void;
	onOn<K extends keyof HTMLElementEventMap>(
		target: EventTarget | string,
		event: K,
		callback: (event: HTMLElementEventMap[K]) => void,
		options?: boolean | AddEventListenerOptions,
	): (() => void) | null;
	onCreateElement<T extends keyof HTMLElementTagNameMap>(
		tagName: T,
		options?: ElementCreationOptions,
	): HTMLElementTagNameMap[T];
	onSetHtml(target: Element | string, html: string): void;
	onSetText(target: Element | string, text: string): void;
	onAppend(target: Element | string, child: Element | string): void;
	onRemove(target: Element | string): void;
}
