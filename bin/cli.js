#!/usr/bin/env node

import { execFileSync, execSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { homedir } from "node:os";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

const PACKAGE_SCOPE = "@kodaikabasawa";
const PACKAGE_NAME = "ccmanager";
const BINARY_NAME = "ccmanager";

const PLATFORM_PACKAGES = {
	"darwin-arm64": `${PACKAGE_SCOPE}/${PACKAGE_NAME}-darwin-arm64`,
	"darwin-x64": `${PACKAGE_SCOPE}/${PACKAGE_NAME}-darwin-x64`,
	"linux-arm64": `${PACKAGE_SCOPE}/${PACKAGE_NAME}-linux-arm64`,
	"linux-x64": `${PACKAGE_SCOPE}/${PACKAGE_NAME}-linux-x64`,
	"win32-x64": `${PACKAGE_SCOPE}/${PACKAGE_NAME}-win32-x64`,
};

function getPlatformKey() {
	const platform = process.platform;
	const arch = process.arch;
	return `${platform}-${arch}`;
}

function getBinaryName() {
	return process.platform === "win32" ? `${BINARY_NAME}.exe` : BINARY_NAME;
}

function getBinaryPath() {
	const platformKey = getPlatformKey();
	const platformPackage = PLATFORM_PACKAGES[platformKey];
	const binaryName = getBinaryName();

	if (!platformPackage) {
		console.error(`Unsupported platform: ${platformKey}`);
		console.error(
			`Supported platforms: ${Object.keys(PLATFORM_PACKAGES).join(", ")}`,
		);
		process.exit(1);
	}

	// Dev mode: prefer local dist/ build over platform binaries
	const distPath = join(__dirname, "..", "dist", "cli.js");
	if (existsSync(distPath)) {
		return null; // Signal to use Node.js runner
	}

	// Try to resolve from platform-specific package (installed via optionalDependencies)
	try {
		const packagePath = dirname(
			require.resolve(`${platformPackage}/package.json`),
		);
		const binaryPath = join(packagePath, "bin", binaryName);
		if (existsSync(binaryPath)) {
			return binaryPath;
		}
	} catch {
		// Platform package not installed, continue to fallback
	}

	// Fallback: check if binary was downloaded by postinstall script
	const fallbackPath = join(__dirname, binaryName);
	if (existsSync(fallbackPath)) {
		return fallbackPath;
	}

	console.error(`Could not find ${BINARY_NAME} binary for ${platformKey}`);
	console.error("Please try reinstalling the package:");
	console.error(`  npm install -g ${PACKAGE_NAME}`);
	process.exit(1);
}

function findBun() {
	// Check if already running under Bun
	if (typeof globalThis.Bun !== "undefined") {
		return process.execPath;
	}

	// Check PATH
	try {
		const result = execSync("which bun", { encoding: "utf-8" }).trim();
		if (result && existsSync(result)) return result;
	} catch {
		// not in PATH
	}

	// Check common install locations
	const candidates = [
		join(homedir(), ".bun", "bin", "bun"),
		"/usr/local/bin/bun",
	];
	for (const candidate of candidates) {
		if (existsSync(candidate)) return candidate;
	}

	return null;
}

try {
	const binaryPath = getBinaryPath();
	const args = process.argv.slice(2);

	if (binaryPath === null) {
		// Dev mode: run dist/cli.js with Bun (required for Bun.Terminal PTY API)
		const distPath = join(__dirname, "..", "dist", "cli.js");
		const bunPath = findBun();
		if (!bunPath) {
			console.error(
				"Error: Bun runtime is required but not found. Install it: curl -fsSL https://bun.sh/install | bash",
			);
			process.exit(1);
		}
		execFileSync(bunPath, ["--no-env-file", distPath, ...args], {
			stdio: "inherit",
			env: process.env,
		});
	} else {
		execFileSync(binaryPath, args, {
			stdio: "inherit",
			env: process.env,
		});
	}
} catch (error) {
	if (error.status !== undefined) {
		process.exit(error.status);
	}
	console.error("Failed to execute ccmanager:", error.message);
	process.exit(1);
}
