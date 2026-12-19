import { randomUUID } from 'node:crypto';
import { access } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { sessionPath, telegramCredentials } from './config';
import { signInTelegram } from './login';

const timeoutMs = 5 * 60 * 1000;
const fields = {
	phone: { label: 'Номер телефона', type: 'tel', autocomplete: 'tel', max: 20 },
	code: { label: 'Код входа из Telegram', type: 'password', autocomplete: 'one-time-code', max: 16 },
	password: { label: 'Облачный пароль Telegram', type: 'password', autocomplete: 'current-password', max: 512 },
};
type Field = keyof typeof fields;

function page(response: ServerResponse, body: string, refresh = false, revealPassword = false) {
	const nonce = revealPassword ? randomUUID() : undefined;
	const policy = "default-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'" +
		(nonce ? `; script-src 'nonce-${nonce}'` : '');
	response.writeHead(200, {
		'Content-Type': 'text/html; charset=utf-8',
		'Cache-Control': 'no-store',
		'Content-Security-Policy': policy,
		'Referrer-Policy': 'same-origin',
		'X-Content-Type-Options': 'nosniff',
	});
	const script = nonce ? `<script nonce="${nonce}">
		const input = document.getElementById('value');
		const toggle = document.getElementById('toggle-password');
		toggle.addEventListener('click', () => {
			const shown = input.type === 'password';
			input.type = shown ? 'text' : 'password';
			toggle.setAttribute('aria-pressed', String(shown));
			const label = shown ? 'Скрыть пароль' : 'Показать пароль';
			toggle.setAttribute('aria-label', label);
			toggle.title = label;
		});
	</script>` : '';
	response.end(`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${refresh ? '<meta http-equiv="refresh" content="1">' : ''}<title>Вход в Telegram</title><main><h1>Вход в Telegram</h1>${body}</main>${script}</html>`);
}

async function readForm(request: IncomingMessage) {
	let size = 0;
	const chunks: Buffer[] = [];
	for await (const chunk of request) {
		size += chunk.length;
		if (size > 4096) throw new Error('Form is too large.');
		chunks.push(chunk);
	}
	return new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
}

export function createBrowserLogin() {
	let active: Promise<{ url: string; expires_at: string }> | undefined;
	let stop: (() => void) | undefined;

	async function start() {
		await access(sessionPath).then(
			() => { throw new Error('A Telegram session already exists.'); },
			(error: NodeJS.ErrnoException) => { if (error.code !== 'ENOENT') throw error; },
		);
		telegramCredentials();
		const abort = new AbortController();
		const path = '/' + randomUUID();
		const expires = Date.now() + timeoutMs;
		let origin: string;
		let prompt: { field: Field; nonce: string; resolve: (value: string) => void } | undefined;
		let result: 'signed-in' | 'failed' | undefined;
		let failureCode = 'SIGN_IN_FAILED';
		let invalid: 'code' | 'password' | undefined;

		const ask = (field: Field) => new Promise<string>((resolve, reject) => {
			abort.signal.throwIfAborted();
			const cancel = () => reject(new Error('Telegram sign-in expired or was cancelled.'));
			abort.signal.addEventListener('abort', cancel, { once: true });
			prompt = {
				field,
				nonce: randomUUID(),
				resolve(value) {
					abort.signal.removeEventListener('abort', cancel);
					resolve(value);
				},
			};
		});

		async function handle(request: IncomingMessage, response: ServerResponse) {
			if (request.headers.host !== new URL(origin).host || request.url !== path) {
				response.writeHead(404).end();
				return;
			}
			if (request.method === 'POST') {
				const current = prompt;
				const suppliedOrigin = request.headers.origin;
				const sameOrigin = suppliedOrigin === origin ||
					((suppliedOrigin === undefined || suppliedOrigin === 'null') &&
						request.headers['sec-fetch-site'] === 'same-origin');
				if (!current || !sameOrigin ||
					request.headers['content-type']?.split(';')[0] !== 'application/x-www-form-urlencoded') {
					response.writeHead(403).end();
					return;
				}
				const form = await readForm(request);
				const supplied = form.get('value') || '';
				const value = current.field === 'password' ? supplied : supplied.trim();
				if (current !== prompt || form.get('nonce') !== current.nonce || abort.signal.aborted) {
					response.writeHead(409).end();
					return;
				}
				if (!value || value.length > fields[current.field].max ||
					(current.field === 'phone' && !/^\+[1-9]\d{6,14}$/.test(value)) ||
					(current.field === 'code' && !/^\d{3,16}$/.test(value))) {
					page(response, '<p>Проверьте введённое значение и попробуйте ещё раз.</p><p><a href="">Вернуться к форме</a></p>');
					return;
				}
				prompt = undefined;
				response.writeHead(303, { Location: path, 'Cache-Control': 'no-store' }).end();
				current.resolve(value);
				return;
			}
			if (request.method !== 'GET') {
				response.writeHead(405, { Allow: 'GET, POST' }).end();
				return;
			}
			if (result) {
				page(response, result === 'signed-in'
					? '<p>Вход выполнен. Закройте страницу и вернитесь к агенту.</p>'
					: `<p>Не удалось войти в Telegram (${failureCode}). Закройте страницу и попросите агента начать заново.</p>`);
				return;
			}
			if (!prompt) {
				page(response, '<p>Ожидание ответа Telegram…</p>', true);
				return;
			}
			const { field, nonce } = prompt;
			const { label, type, autocomplete, max } = fields[field];
			const passwordStep = field === 'password';
			const help = passwordStep ? '<p>Введите пароль двухэтапной аутентификации, который вы задали в настройках Telegram.</p>' : '';
			const error = invalid === field ? `<p role="alert">${passwordStep ? 'Неверный облачный пароль.' : 'Неверный код.'} Попробуйте ещё раз.</p>` : '';
			const toggle = passwordStep ? '<button id="toggle-password" type="button" aria-label="Показать пароль" aria-pressed="false" title="Показать пароль">👁</button>' : '';
			page(response, `${help}${error}<form method="post"><input type="hidden" name="nonce" value="${nonce}"><p><label for="value">${label}</label></p><p><input id="value" name="value" type="${type}" autocomplete="${autocomplete}" maxlength="${max}" required autofocus> ${toggle}</p><button>Продолжить</button></form>`, false, passwordStep);
		}

		const http = createServer((request, response) => {
			void handle(request, response).catch(() => {
				if (!response.headersSent) response.writeHead(400);
				response.end();
			});
		});
		http.requestTimeout = 10_000;
		await new Promise<void>((resolve, reject) => {
			http.once('error', reject);
			http.listen(0, '127.0.0.1', resolve);
		});
		origin = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
		const timer = setTimeout(() => close(), timeoutMs);
		const close = () => {
			if (abort.signal.aborted) return;
			clearTimeout(timer);
			abort.abort();
			prompt = undefined;
			http.closeAllConnections();
			http.close();
			if (stop === close) {
				stop = undefined;
				active = undefined;
			}
		};
		stop = close;
		const phone = process.env.TELEGRAM_LOGIN_PHONE?.trim();
		void signInTelegram({
			phoneNumber: () => phone ? Promise.resolve(phone) : ask('phone'),
			phoneCode: () => ask('code'),
			password: () => ask('password'),
		}, false, abort.signal, (field) => { invalid = field; }).then(
			() => { result = 'signed-in'; },
			(error: { errorMessage?: string; code?: string }) => {
				const code = error?.errorMessage ?? error?.code;
				if (typeof code === 'string' && /^[A-Z][A-Z0-9_]{2,64}$/.test(code)) failureCode = code;
				result = 'failed';
			},
		).finally(() => {
			prompt = undefined;
			clearTimeout(timer);
			if (!abort.signal.aborted) setTimeout(close, 30_000).unref();
		});
		return { url: origin + path, expires_at: new Date(expires).toISOString() };
	}

	return {
		start() {
			active ??= start().catch((error: unknown) => {
				active = undefined;
				throw error;
			});
			return active;
		},
		close() { stop?.(); },
	};
}
