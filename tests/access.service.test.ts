import { afterEach, describe, expect, it } from "vitest";

import {
	onCan,
	onCapabilitiesFor,
	onHasRole,
	onRegisterRole,
	onResetRoles,
	onRoles,
} from "@/core/services/access.service";
import type { AccessCapability, AccessSubject } from "@/types/index";

const author: AccessSubject = { id: 1, roles: ["author"] };
const editor: AccessSubject = { id: 2, roles: ["editor"] };
const member: AccessSubject = { id: 3, roles: ["member"] };
const guest: AccessSubject = { id: 4, roles: ["guest"] };
const owner: AccessSubject = { id: 5, roles: ["owner"] };

afterEach(() => {
	onResetRoles();
});

describe("AccessService", () => {
	describe("onCan", () => {
		it("lets authors manage only their own content", () => {
			expect(onCan(author, "content:create")).toBe(true);
			expect(onCan(author, "content:edit:own")).toBe(true);
			expect(onCan(author, "content:publish")).toBe(false);
			expect(onCan(author, "content:edit:any")).toBe(false);
		});

		it("lets higher roles inherit lower-role capabilities", () => {
			expect(onCan(editor, "content:create")).toBe(true);
			expect(onCan(editor, "conversations:use")).toBe(true);
			expect(onCan(owner, "content:publish")).toBe(true);
			expect(onCan(owner, "system:admin")).toBe(true);
		});

		it("denies members any content management", () => {
			expect(onCan(member, "content:create")).toBe(false);
			expect(onCan(member, "conversations:use")).toBe(true);
		});

		it("denies guests everything (read access is public by default)", () => {
			expect(onCan(guest, "content:create")).toBe(false);
			expect(onCan(guest, "conversations:use")).toBe(false);
		});

		it("denies subjects without roles", () => {
			expect(onCan({ id: 6, roles: [] }, "conversations:use")).toBe(false);
		});

		it("grants when any of several roles allows it", () => {
			const multi: AccessSubject = { id: 7, roles: ["member", "author"] };
			expect(onCan(multi, "content:create")).toBe(true);
			expect(onCan(multi, "content:publish")).toBe(false);
		});

		it("returns false for capabilities granted to no role", () => {
			const unknown = "content:translate" as AccessCapability;
			expect(onCan(owner, unknown)).toBe(false);
		});
	});

	describe("onHasRole", () => {
		it("checks exact membership without hierarchy", () => {
			expect(onHasRole(author, "author")).toBe(true);
			expect(onHasRole(owner, "admin")).toBe(false);
		});
	});

	describe("onCapabilitiesFor", () => {
		it("resolves inheritance across the hierarchy", () => {
			expect(onCapabilitiesFor("guest")).toEqual([]);
			expect(onCapabilitiesFor("member")).toEqual(["conversations:use"]);
			expect(onCapabilitiesFor("author")).toContain("conversations:use");
			expect(onCapabilitiesFor("owner")).toContain("content:create");
		});

		it("throws on unknown roles", () => {
			expect(() => onCapabilitiesFor("superuser" as never)).toThrow("Unknown access role");
		});
	});

	describe("onRegisterRole", () => {
		it("extends a built-in role with new capabilities", () => {
			onRegisterRole({
				slug: "member",
				label: "Member",
				rank: 5,
				capabilities: ["conversations:use", "content:create"],
			});

			expect(onCan(member, "content:create")).toBe(true);
			expect(onCan(author, "content:create")).toBe(true);
		});

		it("copies the definition so later mutations cannot escalate", () => {
			const definition = {
				slug: "member" as const,
				label: "Member",
				rank: 5,
				capabilities: ["conversations:use" as const],
			};
			onRegisterRole(definition);

			definition.capabilities.push("system:admin");

			expect(onCan(member, "system:admin")).toBe(false);
		});

		it("registers a deployment-specific role that inherits by rank", () => {
			onRegisterRole({
				slug: "rrhh",
				label: "RRHH",
				rank: 4,
				capabilities: ["nomina:aprobar"],
			});

			// rank 4 sits at `member`'s level, so it inherits nothing above it.
			expect(onCan({ id: 4, roles: ["rrhh"] }, "conversations:use")).toBe(true);
			expect(onCan({ id: 4, roles: ["rrhh"] }, "nomina:aprobar")).toBe(true);
			expect(onCan({ id: 4, roles: ["rrhh"] }, "content:create")).toBe(false);
		});

		it("rejects a malformed definition instead of poisoning the registry", () => {
			expect(() =>
				onRegisterRole({
					slug: "broken",
					label: "Broken",
					rank: 4,
					// not namespaced — the shape the schema rejects
					capabilities: ["nominaaprobar" as AccessCapability],
				}),
			).toThrow(/rejected role definition "broken"/);

			expect(onRoles().some((role) => role.slug === "broken")).toBe(false);
		});

		it("rejects a definition whose slug is not a slug", () => {
			expect(() =>
				onRegisterRole({
					slug: "Not A Role" as AccessRole,
					label: "Bad",
					rank: 4,
					capabilities: ["nomina:aprobar" as AccessCapability],
				}),
			).toThrow(/rejected role definition/);
		});
	});

	describe("registry isolation", () => {
		it("returns copies from onRoles so callers cannot mutate state", () => {
			const listed = onRoles();
			const adminRole = listed.find((role) => role.slug === "admin");
			adminRole?.capabilities.push("system:admin");

			expect(onCan({ id: 9, roles: ["admin"] }, "system:admin")).toBe(false);
		});

		it("restores defaults after onResetRoles", () => {
			onRegisterRole({
				slug: "guest",
				label: "Guest",
				rank: 6,
				capabilities: ["content:create"],
			});
			expect(onCan(guest, "content:create")).toBe(true);

			onResetRoles();

			expect(onCan(guest, "content:create")).toBe(false);
		});
	});

	describe("onRoles", () => {
		it("lists roles ordered from most to least privileged", () => {
			expect(onRoles().map((role) => role.slug)).toEqual([
				"owner",
				"admin",
				"editor",
				"author",
				"member",
				"guest",
			]);
		});
	});
});
