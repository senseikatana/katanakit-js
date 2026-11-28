import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { runCli } from "@/adapters/cli/index.js";

const realArgv = process.argv;
const originalPassphrase = process.env.KATANAKITAI_PASSPHRASE;
const originalVaultPath = process.env.KATANAKITAI_VAULT;

let vaultPath = "";

function setArgv(...args: string[]): void {
	(process as { argv: string[] }).argv = ["node", "kai", ...args];
}

function stdoutCalls(): string[] {
	return vi
		.mocked(process.stdout.write)
		.mock.calls.map((call) => String(call[0]))
		.join("");
}

function stderrCalls(): string[] {
	return vi
		.mocked(process.stderr.write)
		.mock.calls.map((call) => String(call[0]))
		.join("");
}

describe("kai CLI", () => {
	let exitSpy: ReturnType<typeof vi.spyOn>;

	beforeEach(() => {
		vaultPath = `${process.env.TMPDIR ?? "/tmp"}/kai-vault-${Date.now()}-${Math.random().toString(36).slice(2)}.enc.json`;
		process.env.KATANAKITAI_VAULT = vaultPath;
		exitSpy = vi.spyOn(process, "exit").mockImplementation((() => undefined) as never);
		vi.spyOn(process.stdout, "write").mockImplementation(() => true);
		vi.spyOn(process.stderr, "write").mockImplementation(() => true);
	});

	afterEach(() => {
		vi.restoreAllMocks();
		(process as { argv: string[] }).argv = realArgv;
		if (originalPassphrase === undefined) delete process.env.KATANAKITAI_PASSPHRASE;
		else process.env.KATANAKITAI_PASSPHRASE = originalPassphrase;
		if (originalVaultPath === undefined) delete process.env.KATANAKITAI_VAULT;
		else process.env.KATANAKITAI_VAULT = originalVaultPath;
	});

	it("prints usage without arguments", async () => {
		setArgv();
		await runCli();

		expect(stdoutCalls()).toContain("kai (katanakitAI)");
		expect(exitSpy).not.toHaveBeenCalled();
	});

	it("prints usage for the help command", async () => {
		setArgv("help");
		await runCli();

		expect(stdoutCalls()).toContain("Usage:");
		expect(exitSpy).not.toHaveBeenCalled();
	});

	it("fails with exit code 1 on an unknown command group", async () => {
		setArgv("bogus");
		await runCli();

		expect(exitSpy).toHaveBeenCalledWith(1);
		expect(stderrCalls()).toContain('Unknown command "bogus"');
	});

	it("requires a passphrase for vault-backed commands", async () => {
		delete process.env.KATANAKITAI_PASSPHRASE;
		setArgv("keys", "list");
		await runCli();

		expect(exitSpy).toHaveBeenCalledWith(1);
		expect(stderrCalls()).toContain("KATANAKITAI_PASSPHRASE is not set");
	});

	it("lists keys from a fresh vault as empty", async () => {
		process.env.KATANAKITAI_PASSPHRASE = "test-passphrase";
		setArgv("keys", "list");
		await runCli();

		expect(stdoutCalls()).toContain("No keys stored yet");
		expect(exitSpy).not.toHaveBeenCalled();
	});

	it("lists agents without touching the vault", async () => {
		setArgv("agents", "list");
		await runCli();

		expect(stdoutCalls()).not.toBe("");
		expect(exitSpy).not.toHaveBeenCalled();
	});

	it("stores an MCP server end to end", async () => {
		process.env.KATANAKITAI_PASSPHRASE = "test-passphrase";
		setArgv("mcp", "add", "ctx", "--url", "https://mcp.example.com/mcp");
		await runCli();

		expect(stdoutCalls()).toContain('MCP server "ctx"');
		expect(exitSpy).not.toHaveBeenCalled();
	});
});