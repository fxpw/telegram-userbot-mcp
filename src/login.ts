import { chmod, rename, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { StringSession } from 'telegram/sessions';
import { configDir, inbox, makePrivateDirectory, outbox, sessionPath } from './config';
import { createClient } from './telegram';

export async function login() {
	if (!process.stdin.isTTY || !process.stderr.isTTY) {
		throw new Error('Login needs an interactive terminal. For Docker use -it.');
	}
	const session = new StringSession('');
	const client = createClient(session);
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
		await client.start({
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
			onError: (error) => { throw error; },
		});
		await makePrivateDirectory(configDir);
		await makePrivateDirectory(inbox);
		await makePrivateDirectory(outbox);
		const temp = sessionPath + '.' + randomUUID();
		try {
			await writeFile(temp, session.save() + '\n', { mode: 0o600, flag: 'wx' });
			await chmod(temp, 0o600);
			await rename(temp, sessionPath);
		} finally {
			await rm(temp, { force: true });
		}
		console.error('Telegram session saved.');
	} finally {
		input.close();
		await client.destroy();
	}
}
