import { link, rename, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { StringSession } from 'telegram/sessions';
import { configDir, inbox, makePrivateDirectory, outbox, sessionPath } from './config';
import type { UserAuthParams } from 'telegram/client/auth';
import { createClient } from './telegram';

type LoginPrompts = Pick<UserAuthParams, 'phoneNumber' | 'phoneCode' | 'password'>;
type RetryField = 'code' | 'password';

export async function signInTelegram(
	prompts: LoginPrompts,
	replace: boolean,
	signal: AbortSignal,
	onRetry?: (field: RetryField) => void,
) {
	const session = new StringSession('');
	// Signing in may migrate the connection to the phone number’s home data center.
	const client = createClient(session, 3);
	const disconnect = () => { void client.destroy().catch(() => undefined); };
	signal.addEventListener('abort', disconnect, { once: true });
	try {
		signal.throwIfAborted();
		await client.start({
			...prompts,
			onError(error) {
				const code = (error as { errorMessage?: string }).errorMessage;
				if (onRetry && !signal.aborted) {
					if (code === 'PHONE_CODE_INVALID') return onRetry('code');
					if (code === 'PASSWORD_HASH_INVALID') return onRetry('password');
				}
				throw error;
			},
		});
		signal.throwIfAborted();
		const saved = session.save();
		if (!saved) throw new Error('Telegram did not return a session.');
		await makePrivateDirectory(configDir);
		await makePrivateDirectory(inbox);
		await makePrivateDirectory(outbox);
		const temp = sessionPath + '.' + randomUUID();
		try {
			await writeFile(temp, saved + '\n', { mode: 0o600, flag: 'wx' });
			signal.throwIfAborted();
			if (replace) await rename(temp, sessionPath);
			else await link(temp, sessionPath);
		} finally {
			await rm(temp, { force: true });
		}
	} finally {
		signal.removeEventListener('abort', disconnect);
		await client.destroy();
	}
}

export async function login() {
	if (!process.stdin.isTTY || !process.stderr.isTTY) {
		throw new Error('Login needs an interactive terminal. For Docker use -it.');
	}
	let hidden = false;
	const output = new Writable({
		write(chunk, encoding, callback) {
			if (hidden) callback();
			else process.stderr.write(chunk, encoding, callback);
		},
	});
	const input = createInterface({ input: process.stdin, output, terminal: true });
	const interrupted = new AbortController();
	input.on('SIGINT', () => interrupted.abort());
	input.once('close', () => interrupted.abort());
	const options = { signal: interrupted.signal };

	try {
		await signInTelegram({
			phoneNumber: async () => (await input.question('Phone number (international format): ', options)).trim(),
			phoneCode: async () => {
				process.stderr.write('Telegram login code: ');
				hidden = true;
				try {
					return (await input.question('', options)).trim();
				} finally {
					hidden = false;
					process.stderr.write('\n');
				}
			},
			password: async () => {
				process.stderr.write('Telegram two-step verification password: ');
				hidden = true;
				try {
					return await input.question('', options);
				} finally {
					hidden = false;
					process.stderr.write('\n');
				}
			},
		}, true, interrupted.signal);
		console.error('Telegram session saved.');
	} finally {
		input.close();
	}
}
