// ============================================================
// DOM facade — standalone functions with SSR-safe guards.
// ============================================================

/**
 * Resolves a target to an Element, accepting either a string selector or an element reference.
 *
 * @param target - A CSS selector string or an Element instance.
 * @returns The resolved Element, or `null` if not found.
 */
function resolve<T extends Element = HTMLElement>(target: T | string): T | null {
	return typeof target === "string" ? onQuerySelector<T>(target) : target;
}

/**
 * Checks whether the code is running in a browser environment.
 *
 * @returns `true` if both `window` and `document` are defined.
 *
 * @example
 * ```ts
 * if (onIsBrowser()) {
 *   // safe to access DOM APIs
 * }
 * ```
 */
export const onIsBrowser = (): boolean =>
	typeof window !== "undefined" && typeof document !== "undefined";

/**
 * Returns the root `<html>` element, or `null` outside a browser.
 *
 * @returns The `document.documentElement` element.
 *
 * @example
 * ```ts
 * const root = onGetRoot();
 * root?.setAttribute("lang", "en");
 * ```
 */
export const onGetRoot = (): HTMLElement | null => {
	if (!onIsBrowser()) return null;
	return document.documentElement;
};

/**
 * Returns the `<body>` element, or `null` outside a browser.
 *
 * @returns The `document.body` element cast as `HTMLBodyElement`.
 *
 * @example
 * ```ts
 * const body = onGetBody();
 * body?.classList.add("loaded");
 * ```
 */
export const onGetBody = (): HTMLBodyElement | null => {
	if (!onIsBrowser()) return null;
	return document.body as HTMLBodyElement | null;
};

/**
 * Finds an element by its `id` attribute.
 *
 * @typeParam T - The expected HTMLElement subtype.
 * @param id - The element id (without `#`).
 * @returns The matching element, or `null`.
 *
 * @example
 * ```ts
 * const btn = onGetElementById<HTMLButtonElement>("submit-btn");
 * ```
 */
export const onGetElementById = <T extends HTMLElement = HTMLElement>(id: string): T | null => {
	if (!onIsBrowser()) return null;
	return document.getElementById(id) as T | null;
};

/**
 * Finds the first element matching a class name.
 *
 * @typeParam T - The expected HTMLElement subtype.
 * @param className - A class name, with or without a leading `.`.
 * @returns The matching element, or `null`.
 *
 * @example
 * ```ts
 * const card = onGetElementByClass(".card");
 * const card2 = onGetElementByClass("card"); // equivalent
 * ```
 */
export const onGetElementByClass = <T extends HTMLElement = HTMLElement>(
	className: string,
): T | null => {
	if (!onIsBrowser()) return null;
	const formattedSelector = className.startsWith(".") ? className : `.${className}`;
	return document.querySelector<T>(formattedSelector);
};

/**
 * Returns the first element matching a CSS selector.
 *
 * @typeParam E - The expected Element subtype.
 * @param selector - A CSS selector string.
 * @returns The matching element, or `null`.
 *
 * @example
 * ```ts
 * const el = onQuerySelector<HTMLElement>(".my-class");
 * ```
 */
export const onQuerySelector: {
	<K extends keyof HTMLElementTagNameMap>(selector: K): HTMLElementTagNameMap[K] | null;
	<E extends Element = HTMLElement>(selector: string): E | null;
} = <E extends Element = HTMLElement>(selector: string): E | null => {
	if (!onIsBrowser()) return null;
	return document.querySelector<E>(selector);
};

/**
 * Returns all elements matching a CSS selector.
 *
 * @typeParam E - The expected Element subtype.
 * @param selector - A CSS selector string.
 * @returns An array of matching elements.
 *
 * @example
 * ```ts
 * const items = onQuerySelectorAll<HTMLLIElement>("li.item");
 * items.forEach(el => console.log(el.textContent));
 * ```
 */
export const onQuerySelectorAll: {
	<K extends keyof HTMLElementTagNameMap>(selector: K): HTMLElementTagNameMap[K][];
	<E extends Element = HTMLElement>(selector: string): E[];
} = <E extends Element = HTMLElement>(selector: string): E[] => {
	if (!onIsBrowser()) return [];
	return Array.from(document.querySelectorAll<E>(selector));
};

/**
 * Adds one or more CSS classes to the target element.
 *
 * @param target - A CSS selector string or an Element instance.
 * @param className - The class name to add.
 *
 * @example
 * ```ts
 * onAddClass("#header", "sticky");
 * onAddClass(myElement, "visible");
 * ```
 */
export const onAddClass = (target: Element | string, className: string): void => {
	resolve(target)?.classList.add(className);
};

/**
 * Removes CSS class(es) from the target element.
 *
 * @param target - A CSS selector string or an Element instance.
 * @param className - A single class name or an array of class names to remove.
 *
 * @example
 * ```ts
 * onRemoveClass("#header", "sticky");
 * onRemoveClass(myElement, ["visible", "active"]);
 * ```
 */
export const onRemoveClass = (target: Element | string, className: string | string[]): void => {
	const el = resolve(target);
	if (!el) return;
	if (Array.isArray(className)) {
		el.classList.remove(...className);
	} else {
		el.classList.remove(className);
	}
};

/**
 * Toggles a CSS class on the target element.
 *
 * @param target - A CSS selector string or an Element instance.
 * @param className - The class name to toggle.
 * @param force - If provided, forces the class on (`true`) or off (`false`).
 * @returns `true` if the class is now present, `false` if removed, or `undefined` if element not found.
 *
 * @example
 * ```ts
 * onToggleClass(".sidebar", "open");
 * onToggleClass(".sidebar", "hidden", false);
 * ```
 */
export const onToggleClass = (
	target: Element | string,
	className: string,
	force?: boolean,
): boolean | undefined => {
	return resolve(target)?.classList.toggle(className, force);
};

/**
 * Checks whether the target element has a given CSS class.
 *
 * @param target - A CSS selector string or an Element instance.
 * @param className - The class name to check.
 * @returns `true` if the class exists, `false` otherwise.
 *
 * @example
 * ```ts
 * if (onHasClass(".btn", "disabled")) {
 *   // button is disabled
 * }
 * ```
 */
export const onHasClass = (target: Element | string, className: string): boolean => {
	return resolve(target)?.classList.contains(className) ?? false;
};

/**
 * Gets the value of an attribute from the target element.
 *
 * @param target - A CSS selector string or an Element instance.
 * @param attr - The attribute name.
 * @returns The attribute value, or `null` if not present or element not found.
 *
 * @example
 * ```ts
 * const href = onGetAttribute("a.link", "href");
 * ```
 */
export const onGetAttribute = (target: Element | string, attr: string): string | null => {
	return resolve(target)?.getAttribute(attr) ?? null;
};

/**
 * Sets an attribute on the target element with XSS protection.
 * Blocks event-handler attributes (`on*`) and `javascript:` URLs.
 *
 * @param target - A CSS selector string or an Element instance.
 * @param attr - The attribute name.
 * @param value - The value to set.
 * @throws {Error} If the attribute is an event handler or contains a `javascript:` URL.
 *
 * @example
 * ```ts
 * onSetAttribute("img.hero", "src", "/photo.jpg");
 * onSetAttribute("a.link", "href", "https://example.com");
 * ```
 */
export const onSetAttribute = (target: Element | string, attr: string, value: string): void => {
	// Block event-handler attributes to prevent XSS.
	if (/^on/i.test(attr)) {
		throw new Error(`[DomService] Attribute "${attr}" is not allowed. Use onOn() for events.`);
	}

	const normalizedAttr = attr.toLowerCase();
	const urlLikeAttrs = new Set(["href", "src", "xlink:href", "action", "formaction"]);

	// Strip control characters so "java\nscript:" can't bypass the scheme check.
	const sanitized = value.replace(/\p{Cc}+/gu, "");

	if (urlLikeAttrs.has(normalizedAttr)) {
		const scheme = sanitized
			.trim()
			.match(/^\s*([a-z][a-z0-9+.-]*):/i)?.[1]
			.toLowerCase();

		if (scheme === "javascript" || scheme === "vbscript") {
			throw new Error(`[DomService] "${scheme}:" URLs are not allowed in attribute "${attr}".`);
		}
		// Only raster data: URIs are allowed (SVG can carry <script>/<foreignObject>).
		if (scheme === "data" && !/^data:image\/(?:png|jpe?g|gif|webp);/i.test(sanitized.trim())) {
			throw new Error(
				`[DomService] Only raster data:image/(png|jpg|gif|webp) URLs are allowed in attribute "${attr}".`,
			);
		}
	}

	// `srcdoc` is a full HTML sink: entity-encoded payloads can bypass a regex.
	// Refuse it outright — use a real sanitizer (e.g. DOMPurify) for iframe HTML.
	if (normalizedAttr === "srcdoc") {
		throw new Error(
			`[DomService] "srcdoc" is not allowed. Sanitize the HTML with a dedicated library.`,
		);
	}

	resolve(target)?.setAttribute(attr, value);
};

/**
 * Removes an attribute from the target element.
 *
 * @param target - A CSS selector string or an Element instance.
 * @param attr - The attribute name to remove.
 *
 * @example
 * ```ts
 * onRemoveAttribute("input", "disabled");
 * ```
 */
export const onRemoveAttribute = (target: Element | string, attr: string): void => {
	resolve(target)?.removeAttribute(attr);
};

/**
 * Gets a `data-*` attribute value from the target element.
 *
 * @param target - A CSS selector string or an HTMLElement instance.
 * @param key - The data key (without the `data-` prefix).
 * @returns The data attribute value, or `undefined`.
 *
 * @example
 * ```ts
 * const id = onGetDataAttribute("tr.row", "userId");
 * ```
 */
export const onGetDataAttribute = (
	target: HTMLElement | string,
	key: string,
): string | undefined => {
	return resolve<HTMLElement>(target)?.dataset[key];
};

/**
 * Sets a `data-*` attribute on the target element.
 *
 * @param target - A CSS selector string or an HTMLElement instance.
 * @param key - The data key (without the `data-` prefix).
 * @param value - The value to set.
 *
 * @example
 * ```ts
 * onSetDataAttribute("tr.row", "status", "active");
 * ```
 */
export const onSetDataAttribute = (
	target: HTMLElement | string,
	key: string,
	value: string,
): void => {
	const el = resolve<HTMLElement>(target);
	if (el) el.dataset[key] = value;
};

/**
 * Attaches an event listener to the target element and returns a cleanup function.
 *
 * @typeParam K - The event type key from `HTMLElementEventMap`.
 * @param target - An EventTarget instance or a CSS selector string.
 * @param event - The event name to listen for.
 * @param callback - The event handler.
 * @param options - Optional `addEventListener` options.
 * @returns A function that removes the listener, or `null` if not in a browser.
 *
 * @example
 * ```ts
 * const off = onOn("#btn", "click", (e) => console.log("clicked", e));
 * // later:
 * off?.();
 * ```
 */
export const onOn = <K extends keyof HTMLElementEventMap>(
	target: EventTarget | string,
	event: K,
	callback: (event: HTMLElementEventMap[K]) => void,
	options?: boolean | AddEventListenerOptions,
): (() => void) | null => {
	if (!onIsBrowser()) return null;
	const el = typeof target === "string" ? onQuerySelector(target) : target;
	if (!el) return null;

	const handler = callback as EventListener;
	el.addEventListener(event, handler, options);
	return () => el.removeEventListener(event, handler, options);
};

/**
 * Creates a new HTML element.
 *
 * @typeParam T - The tag name from `HTMLElementTagNameMap`.
 * @param tagName - The tag name to create.
 * @param options - Optional element creation options.
 * @returns The newly created element.
 * @throws {Error} If called outside a browser environment.
 *
 * @example
 * ```ts
 * const div = onCreateElement("div");
 * const input = onCreateElement("input", { is: "custom-input" });
 * ```
 */
export const onCreateElement = <T extends keyof HTMLElementTagNameMap>(
	tagName: T,
	options?: ElementCreationOptions,
): HTMLElementTagNameMap[T] => {
	if (!onIsBrowser()) {
		throw new Error("Cannot create elements in non-browser environment");
	}
	return document.createElement<T>(tagName, options);
};

/**
 * Sets `innerHTML` on the target element.
 *
 * **XSS risk:** this is an HTML injection sink. Never pass unsanitized
 * user input. Prefer {@link onSetText} for plain text, or sanitize with
 * a trusted library (e.g. DOMPurify) before calling this function.
 *
 * @param target - A CSS selector string or an Element instance.
 * @param html - The HTML string to set.
 *
 * @example
 * ```ts
 * // Safe — trusted static markup
 * onSetHtml("#banner", "<strong>Hello</strong>");
 *
 * // Unsafe — do NOT do this with user content
 * // onSetHtml("#out", userInput);
 * ```
 */
export const onSetHtml = (target: Element | string, html: string): void => {
	const el = resolve(target);
	if (el) el.innerHTML = html ?? "";
};

/**
 * Sets the `textContent` of the target element (safe for user input).
 *
 * @param target - A CSS selector string or an Element instance.
 * @param text - The plain text to set.
 *
 * @example
 * ```ts
 * onSetText("#greeting", "Hello, world!");
 * ```
 */
export const onSetText = (target: Element | string, text: string): void => {
	const el = resolve(target);
	if (el) el.textContent = text;
};

/**
 * Appends a child element to the target parent.
 *
 * @param target - A CSS selector string or an Element instance (the parent).
 * @param child - A CSS selector string or an Element instance (the child).
 *
 * @example
 * ```ts
 * const item = onCreateElement("li");
 * onSetText(item, "New item");
 * onAppend("ul.list", item);
 * ```
 */
export const onAppend = (target: Element | string, child: Element | string): void => {
	const parent = resolve(target);
	const childEl = resolve(child);
	if (parent && childEl) parent.appendChild(childEl);
};

/**
 * Removes the target element from the DOM.
 *
 * @param target - A CSS selector string or an Element instance.
 * @example
 * ```ts
 * onRemove(".modal-overlay");
 * ```
 */
export const onRemove = (target: Element | string): void => {
	resolve(target)?.remove();
};

/**
 * Closes a modal by adding the "hidden" class or removing it from the DOM.
 * Clicking outside the modal or calling this function will hide it.
 *
 * @param modalSelector - A CSS selector string for the modal element.
 * @param onRemoveDOM - If `true`, removes the modal from the DOM entirely.
 *                       If `false`, only adds the "hidden" class (CSS `display: none`).
 * @example
 * ```ts
 * // Hide modal with CSS hidden class (keeps element in DOM)
 * onModalClose(".modal-overlay", false);
 *
 * // Remove modal from DOM completely
 * onModalClose(".modal-overlay", true);
 * ```
 */
export const onModalClose = (modalSelector: string, onRemoveDOM = false): void => {
	const modal = resolve(modalSelector);
	if (!modal) return;

	if (onRemoveDOM) {
		modal.remove();
	} else {
		onToggleClass(modal, "hidden");
	}
};
