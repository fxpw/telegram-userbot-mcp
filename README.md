# Telegram Userbot MCP

An MCP server for your Telegram user account. Browse chats, read and search messages, download attachments, and send text or documents. The server uses Telegram MTProto through GramJS and runs as a local stdio process, with or without Docker.

## Quick start with npm

Use Node.js 22.12 or newer. Create an API ID and hash at [my.telegram.org](https://my.telegram.org/apps). The examples use a POSIX shell. On Windows, the default config directory is `%USERPROFILE%\.config\telegram-userbot-mcp`.

```sh
config_dir="$HOME/.config/telegram-userbot-mcp"
mkdir -p -m 700 "$config_dir"
(umask 077; touch "$config_dir/.env")
```

Add your values to `$config_dir/.env`. Environment variables take precedence, and `TELEGRAM_CONFIG_DIR` can set a different absolute config path.

```dotenv
TELEGRAM_API_ID=your_numeric_api_id
TELEGRAM_API_HASH=your_api_hash
TELEGRAM_ALLOW_WRITE=false
```

Run the interactive login once. Enter your phone number, the login code Telegram sends you, and your two-step verification password if enabled.

```sh
package_url='https://github.com/fxpw/telegram-userbot-mcp/releases/download/v0.1.0/telegram-userbot-mcp-0.1.0.tgz'
npx --yes --package="$package_url" -- telegram-userbot-mcp login
```

Register the stdio process in your MCP client. For Codex CLI:

```sh
codex mcp add telegram-userbot -- npx --yes --package="$package_url" -- telegram-userbot-mcp
```

For clients with an `mcpServers` JSON configuration:

```json
{
  "mcpServers": {
    "telegram-userbot": {
      "command": "npx",
      "args": [
        "--yes",
        "--package=https://github.com/fxpw/telegram-userbot-mcp/releases/download/v0.1.0/telegram-userbot-mcp-0.1.0.tgz",
        "--",
        "telegram-userbot-mcp"
      ]
    }
  }
}
```

You can also install the same archive with `npm install --global "$package_url"` and use `telegram-userbot-mcp` as the MCP command. Treat `session.txt` as an account credential. Keep it private and sign in separately for each independent installation.

## Docker

Build the image from the tagged GitHub source. Use the same config directory for login and subsequent MCP runs.

```sh
docker build -t telegram-userbot-mcp:0.1.0 \
  'https://github.com/fxpw/telegram-userbot-mcp.git#v0.1.0'

docker run --rm -it --user "$(id -u):$(id -g)" \
  --mount "type=bind,src=$config_dir,dst=/data" \
  telegram-userbot-mcp:0.1.0 login

codex mcp add telegram-userbot -- \
  docker run --rm -i --user "$(id -u):$(id -g)" \
  --mount "type=bind,src=$config_dir,dst=/data" \
  telegram-userbot-mcp:0.1.0
```

For other MCP clients, use `docker` as the command and pass the same `run` arguments, with the absolute host config path. Login uses `-it`. MCP uses `-i` and the client starts the container on demand over stdio.

## Tools

| Tool | What it does |
| --- | --- |
| `telegram_status` | Check the account connection and report the Telegram user ID. |
| `telegram_list_chats` | List recent chats, including the archive when requested. |
| `telegram_list_messages` | Read chat history with paging. |
| `telegram_search_messages` | Search text inside a chat. |
| `telegram_get_message` | Read one message by chat and message ID. |
| `telegram_download_media` | Download a photo, video, audio or document. The default limit is 50 MiB, configurable up to 100 MiB per file. |
| `telegram_read_media` | Read a downloaded file in base64 chunks, up to 1 MiB per call. |
| `telegram_send_message` | Send plain text or reply to a message. |
| `telegram_send_file` | Send a document up to 20 MiB, with an optional caption. |

Use `me` for Saved Messages, an `@username`, or the exact chat ID string from `telegram_list_chats`. Reading chat history does not mark messages read.

Sending tools become available after you set `TELEGRAM_ALLOW_WRITE=true` and restart the MCP process. Review the recipient and contents before approving a write in your MCP client. After a timeout, check the chat before retrying.

To send a local file, place it in `files/inbox` under the config directory and pass its filename as `name`. You can also pass its base64 bytes as `data`. Downloads go to `files/outbox` and return a relative path, original name, and `download_id`. Files stay there until you remove them. In Docker, both directories are inside the host-mounted config directory.

## Build from source

```sh
npm ci
npm run typecheck
npm pack
```

The tool names and Telegram integration are based on the Workspace Telegram userbot. The standalone package owns its Telegram connection and uses a local session file.
