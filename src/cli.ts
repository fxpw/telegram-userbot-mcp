#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { loadConfig } from './config';
import { login } from './login';
import { createServer } from './server';

const { version } = require('../package.json') as { version: string };

async function main() {
	const [command = 'serve', ...extra] = process.argv.slice(2);
	if (extra.length) throw new Error('Usage: telegram-userbot-mcp [serve|login|--help|--version]');
	if (command === '--version') {
		console.log(version);
		return;
	}
	if (command === '--help') {
		console.log('Usage: telegram-userbot-mcp [serve|login|--help|--version]');
		return;
	}
	const { allowWrite } = loadConfig();
	if (command === 'login') {
		await login();
		return;
	}
	if (command !== 'serve') throw new Error('Usage: telegram-userbot-mcp [serve|login|--help|--version]');

	// Keep stdout exclusive to the stdio transport, including GramJS diagnostics.
	console.log = console.info = console.warn = console.debug = (...args) => console.error(...args);
	const { server, close } = createServer(version, allowWrite);
	let shuttingDown = false;
	function shutdown() {
		if (shuttingDown) return;
		shuttingDown = true;
		process.stdin.pause();
		void server.close().finally(close).catch(() => { process.exitCode = 1; });
	}
	await server.connect(new StdioServerTransport());
	process.stdin.once('end', shutdown);
	process.once('SIGINT', shutdown);
	process.once('SIGTERM', shutdown);
}

main().catch((error: unknown) => {
	console.error(error instanceof Error ? error.message : 'Telegram MCP failed.');
	process.exitCode = 1;
});
