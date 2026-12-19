# Telegram Userbot MCP

An MCP server for your Telegram user account. Browse chats, read and search messages, download attachments, and send text or documents. The server uses Telegram MTProto through GramJS and runs as a local stdio process, with or without Docker.

Downloads are available on [GitHub Releases](https://github.com/fxpw/telegram-userbot-mcp/releases/latest). Choose the npm archive for Node.js, or a ready-to-load Docker image for Linux AMD64 or ARM64.

## Account setup

At [my.telegram.org](https://my.telegram.org/apps), sign in and open **API development tools** to create a Telegram application. Put its `api_id` and `api_hash` in the local config directory.

```sh
config_dir="$HOME/.config/telegram-userbot-mcp"
mkdir -p -m 700 "$config_dir"
(umask 077; touch "$config_dir/.env")
```

On Windows PowerShell:

```powershell
$configDir = Join-Path $HOME '.config/telegram-userbot-mcp'
New-Item -ItemType Directory -Force $configDir | Out-Null
if (!(Test-Path "$configDir/.env")) { New-Item -ItemType File "$configDir/.env" | Out-Null }
notepad "$configDir/.env"
```

Add your values to the `.env` file. Environment variables take precedence, and `TELEGRAM_CONFIG_DIR` can set a different absolute config path.

```dotenv
TELEGRAM_API_ID=your_numeric_api_id
TELEGRAM_API_HASH=your_api_hash
TELEGRAM_ALLOW_WRITE=false
```

## Sign in from the agent

Ask your MCP agent to call `telegram_start_login` and open the one-time link in your local browser. Enter the phone, Telegram code and two-step password when prompted. The flow expires after five minutes. Set `TELEGRAM_LOGIN_PHONE` in the local `.env` to skip typing the phone number. The credentials go directly to the local sign-in server and stay out of MCP messages. When the page confirms sign-in, ask the agent to call `telegram_status`.

The browser link binds to `127.0.0.1` on the MCP host. For Docker on Linux, add `--network host` to the MCP launch command to reach the link. Docker Desktop requires host networking to be enabled for this option. The terminal login commands below also work with the default Docker network.

## Quick start with npm

With Node.js 22.12 or newer, run the interactive login once. The published package can be started directly from npmjs:

```sh
npx --yes @fxpw/telegram-userbot-mcp@0.1.3 login
codex mcp add telegram-userbot -- npx --yes @fxpw/telegram-userbot-mcp@0.1.3
```

To use the GitHub release archive, run the equivalent commands below. Enter your phone number, the login code Telegram sends you, and your two-step verification password if enabled.

```sh
package_url='https://github.com/fxpw/telegram-userbot-mcp/releases/download/v0.1.3/telegram-userbot-mcp-0.1.3.tgz'
npx --yes --package="$package_url" -- telegram-userbot-mcp login
```

Register the stdio process in your MCP client. For Codex CLI:

```sh
codex mcp add telegram-userbot -- npx --yes --package="$package_url" -- telegram-userbot-mcp
```

On Windows PowerShell, run login and configure Codex with these commands:

```powershell
$packageUrl = 'https://github.com/fxpw/telegram-userbot-mcp/releases/download/v0.1.3/telegram-userbot-mcp-0.1.3.tgz'
npx.cmd --yes "--package=$packageUrl" -- telegram-userbot-mcp login
codex mcp add telegram-userbot -- cmd.exe /d /c npx --yes "--package=$packageUrl" -- telegram-userbot-mcp
```

For clients with an `mcpServers` JSON configuration:

```json
{
  "mcpServers": {
    "telegram-userbot": {
      "command": "npx",
      "args": [
        "--yes",
        "--package=https://github.com/fxpw/telegram-userbot-mcp/releases/download/v0.1.3/telegram-userbot-mcp-0.1.3.tgz",
        "--",
        "telegram-userbot-mcp"
      ]
    }
  }
}
```

You can also install the same archive with `npm install --global "$package_url"` and use `telegram-userbot-mcp` as the MCP command. Treat `session.txt` as an account credential. Keep it private and sign in separately for each independent installation.

## Docker

Install Docker and start its engine. Use the config directory from [Account setup](#account-setup) for login and subsequent MCP runs.

Pull the versioned image from GitHub Container Registry. Docker selects the AMD64 or ARM64 image for your platform.

```sh
docker pull ghcr.io/fxpw/telegram-userbot-mcp:0.1.3
```

Use `ghcr.io/fxpw/telegram-userbot-mcp:0.1.3` as the image name in the login and MCP commands below. The release archives are also available for offline installation.

On Linux, WSL or macOS, download an image built by GitHub Actions. Choose `amd64` for Intel/AMD or `arm64` for Apple Silicon and ARM machines.

```sh
version=0.1.3
arch=amd64
image="telegram-userbot-mcp:$version"
archive="telegram-userbot-mcp-$version-linux-$arch.tar.gz"
release_url="https://github.com/fxpw/telegram-userbot-mcp/releases/download/v$version"
curl -fLO "$release_url/$archive"
docker load --input "$archive"

docker run --rm -it --user "$(id -u):$(id -g)" \
  --mount "type=bind,src=$config_dir,dst=/data" "$image" login

codex mcp add telegram-userbot -- \
  docker run --rm -i --user "$(id -u):$(id -g)" \
  --mount "type=bind,src=$config_dir,dst=/data" "$image"
```

On Windows PowerShell with Docker Desktop in Linux container mode:

```powershell
$version = '0.1.3'
$arch = 'amd64'
$image = "telegram-userbot-mcp:$version"
$archive = "telegram-userbot-mcp-$version-linux-$arch.tar.gz"
$url = "https://github.com/fxpw/telegram-userbot-mcp/releases/download/v$version/$archive"
Invoke-WebRequest -Uri $url -OutFile $archive
docker load --input $archive
docker run --rm -it --mount "type=bind,src=$configDir,dst=/data" $image login
codex mcp add telegram-userbot -- docker run --rm -i --mount "type=bind,src=$configDir,dst=/data" $image
```

For other MCP clients, use `docker` as the command and pass the same `run` arguments, with the absolute host config path. Login uses `-it`. MCP uses `-i` and the client starts the container on demand over stdio.

The [release](https://github.com/fxpw/telegram-userbot-mcp/releases/tag/v0.1.3) also includes `SHA256SUMS`. To verify a downloaded file, compare its hash using `sha256sum`, `shasum -a 256` on macOS, or `Get-FileHash -Algorithm SHA256` on Windows.

## Tools

| Tool | What it does |
| --- | --- |
| `telegram_start_login` | Start sign-in in a local browser and return a one-time link. |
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

## Verify your setup

Restart the MCP client after adding the server. Call `telegram_status` and check for `connected: true`, then list a few messages from Saved Messages with `{"chat_ref":"me","limit":5}`. To try sending, change `TELEGRAM_ALLOW_WRITE` to `true`, restart the MCP client, and explicitly direct the send to Saved Messages using `chat_ref: "me"`.

If the server reports a missing session, run the login command again using the same config directory or Docker bind mount. If sending tools are absent, check the `.env` value and restart the MCP client. If login fails in Docker with a terminal error, check that the login command includes `-it`.

## Build from source

```sh
npm ci
npm run typecheck
npm pack
```

Alternatively, run `docker build -t telegram-userbot-mcp:0.1.3 .` from the checkout.

GitHub Actions typechecks and packages the CLI, attaches it to GitHub Releases, and publishes it to npmjs through [Trusted Publishing](https://docs.npmjs.com/trusted-publishers/). To release a new version, update `package.json`, `package-lock.json`, examples, and the changelog, then push a matching `v<version>` tag. To verify npm Trusted Publishing against an existing release, run **Build and release** on the default branch and enter its tag in the `release_tag` field. The run checks the published archive and the npm OIDC token exchange.

Docker builds are paused by default. Set the repository Actions variable `BUILD_DOCKER` to `true` to build AMD64 and ARM64 images, include them in GitHub Releases, and publish a multi-platform version tag to GHCR. To publish the Docker archives from an existing release to GHCR, run **Publish Docker images to GHCR** and provide its `release_tag`. For the first publish in a namespace, set the container package visibility to **Public** in GitHub Package settings to enable anonymous pulls.

The tool names and Telegram integration are based on the Workspace Telegram userbot. The standalone package owns its Telegram connection and uses a local session file.
