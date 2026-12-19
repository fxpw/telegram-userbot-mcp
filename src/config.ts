import { mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { loadEnvFile } from 'node:process';

export const configDir = resolve(
	process.env.TELEGRAM_CONFIG_DIR || join(homedir(), '.config', 'telegram-userbot-mcp')
);
export const sessionPath = join(configDir, 'session.txt');
export const inbox = join(configDir, 'files', 'inbox');
export const outbox = join(configDir, 'files', 'outbox');

export function loadConfig() {
	try {
		loadEnvFile(join(configDir, '.env'));
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
	}
	return { allowWrite: process.env.TELEGRAM_ALLOW_WRITE === 'true' };
}

export function telegramCredentials() {
	const apiId = Number(process.env.TELEGRAM_API_ID);
	const apiHash = process.env.TELEGRAM_API_HASH || '';
	if (!Number.isInteger(apiId) || apiId < 1 || apiId > 0x7fffffff || !/^[a-f0-9]{32}$/i.test(apiHash)) {
		throw new Error('Set TELEGRAM_API_ID and TELEGRAM_API_HASH in the config directory .env file.');
	}
	return { apiId, apiHash };
}

export async function makePrivateDirectory(path: string) {
	await mkdir(path, { recursive: true, mode: 0o700 });
}
