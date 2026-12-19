import { readFile } from 'node:fs/promises';
import { Api, TelegramClient, utils } from 'telegram';
import { Logger, LogLevel } from 'telegram/extensions/Logger';
import { StringSession } from 'telegram/sessions';
import { sessionPath, telegramCredentials } from './config';

export function createClient(session: StringSession, requestRetries = 1) {
	const { apiId, apiHash } = telegramCredentials();
	return new TelegramClient(session, apiId, apiHash, {
		baseLogger: new Logger(LogLevel.NONE),
		connectionRetries: 2,
		requestRetries,
		floodSleepThreshold: 0,
	});
}

export function createTelegramConnection() {
	let pending: Promise<TelegramClient> | undefined;
	let client: TelegramClient | undefined;
	let closed = false;

	return {
		get() {
			pending ??= (async () => {
				let session: string;
				try {
					session = (await readFile(sessionPath, 'utf8')).trim();
				} catch (error) {
					if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
					throw new Error('Telegram session is missing. Call telegram_start_login or run telegram-userbot-mcp login.');
				}
				if (!session) throw new Error('Telegram session is empty. Run telegram-userbot-mcp login again.');
				if (closed) throw new Error('Telegram MCP is shutting down.');
				client = createClient(new StringSession(session));
				await client.connect();
				if (!await client.isUserAuthorized()) {
					throw new Error('Telegram session is unauthorized. Run telegram-userbot-mcp login again.');
				}
				return client;
			})().catch(async (error: unknown) => {
				await client?.destroy().catch(() => undefined);
				client = undefined;
				pending = undefined;
				throw error;
			});
			return pending;
		},
		async close() {
			if (closed) return;
			closed = true;
			await client?.destroy();
		}
	};
}

export async function resolveChat(client: TelegramClient, chatRef: string) {
	if (!/^-?\d+$/.test(chatRef)) return client.getInputEntity(chatRef);

	try {
		const peer = await client.getInputEntity(chatRef);
		// GramJS may try peer types other than user for a positive numeric ID.
		if (utils.getPeerId(peer) === chatRef) return peer;
	} catch {
		// StringSession does not persist peer access hashes.
	}
	for await (const dialog of client.iterDialogs({ limit: 1000 })) {
		if (dialog.id?.toString() === chatRef) return dialog.inputEntity;
	}
	throw new Error('Chat ID unavailable in recent dialogs. Use @username or list chats first.');
}

export async function getMessage(client: TelegramClient, chatRef: string, id: number) {
	const [message] = await client.getMessages(await resolveChat(client, chatRef), { ids: [id] });
	if (!(message instanceof Api.Message)) throw new Error('Message not found in this chat.');
	return message;
}

export function attachmentInfo(message: Api.Message) {
	if (message.media instanceof Api.MessageMediaPhoto && message.media.photo instanceof Api.Photo) {
		return { name: 'photo.jpg', mime_type: 'image/jpeg', size_bytes: null };
	}
	if (!(message.media instanceof Api.MessageMediaDocument) || !(message.media.document instanceof Api.Document)) {
		return null;
	}
	const { attributes, mimeType, size } = message.media.document;
	const filename = attributes.find((attr) => attr instanceof Api.DocumentAttributeFilename)?.fileName;
	return { name: filename ?? null, mime_type: mimeType, size_bytes: Number(size.toString()) };
}

export function messageInfo(message: Api.Message) {
	return {
		message_id: message.id,
		chat_id: message.chatId?.toString() ?? null,
		sender_id: message.senderId?.toString() ?? null,
		date: new Date(message.date * 1000).toISOString(),
		text: message.message,
		outgoing: message.out ?? false,
		reply_to_message_id: message.replyToMsgId ?? null,
		attachment: attachmentInfo(message),
	};
}
