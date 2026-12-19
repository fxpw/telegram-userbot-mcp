import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, open, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { Api, TelegramClient } from 'telegram';
import { inbox, makePrivateDirectory, outbox } from './config';
import { attachmentInfo } from './telegram';

export const MiB = 1024 * 1024;
export const uploadLimit = 20 * MiB;

export async function readInboxFile(name: string) {
	const path = join(inbox, name);
	if (!(await lstat(path)).isFile()) throw new Error('Inbox entry must be a regular file.');
	const file = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
	try {
		const { size } = await file.stat();
		if (size === 0 || size > uploadLimit) throw new Error('File must be between 1 byte and 20 MiB.');
		const buffer = Buffer.alloc(size);
		const { bytesRead } = await file.read({ buffer, length: size });
		if (bytesRead !== size || (await file.stat()).size !== size) {
			throw new Error('Inbox file changed while reading it.');
		}
		return buffer;
	} finally {
		await file.close();
	}
}

export async function downloadAttachment(
	client: TelegramClient,
	message: Api.Message,
	maxBytes: number,
	signal: AbortSignal,
) {
	const info = attachmentInfo(message);
	if (!info) throw new Error('This message has no downloadable photo or document.');
	if (info.size_bytes !== null && info.size_bytes > maxBytes) {
		throw new Error('Attachment exceeds max_size_mb.');
	}

	const id = randomUUID();
	await makePrivateDirectory(outbox);
	const temp = join(outbox, id + '.part');
	const path = join(outbox, id);
	const file = await open(temp, 'wx', 0o600);
	let size = 0;
	try {
		try {
			signal.throwIfAborted();
			await client.downloadMedia(message, {
				outputFile: {
					write: async (bytes: Buffer) => {
						signal.throwIfAborted();
						if (size + bytes.length > maxBytes) throw new Error('Attachment exceeds max_size_mb.');
						await file.writeFile(bytes);
						size += bytes.length;
					},
				},
			});
			signal.throwIfAborted();
			if (!size || (info.size_bytes !== null && size !== info.size_bytes)) {
				throw new Error('Telegram did not return the complete attachment.');
			}
		} finally {
			await file.close();
		}
		await rename(temp, path);
	} finally {
		await rm(temp, { force: true });
	}
	return { download_id: id, path: `files/outbox/${id}`, ...info, size_bytes: size };
}

export async function readAttachment(id: string, offset: number, length: number) {
	const path = join(outbox, id);
	if (!(await lstat(path)).isFile()) throw new Error('Download is unavailable.');
	const file = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
	try {
		const { size } = await file.stat();
		if (offset > size) throw new Error('Offset is past the end of the attachment.');
		const buffer = Buffer.alloc(Math.min(length, size - offset));
		const { bytesRead } = await file.read({ buffer, position: offset });
		const nextOffset = offset + bytesRead;
		return {
			download_id: id,
			data_base64: buffer.subarray(0, bytesRead).toString('base64'),
			offset,
			next_offset: nextOffset,
			bytes_read: bytesRead,
			eof: nextOffset >= size,
		};
	} finally {
		await file.close();
	}
}
