# Changelog

## [Unreleased]

- Publish the tested AMD64 and ARM64 release images as a single multi-platform tag in GitHub Container Registry.

## [0.1.3]

- Start Telegram sign-in from MCP through a one-time Russian-language browser form with password visibility and retry.

- Publish to npmjs using GitHub Actions OIDC and verify the npm identity against an existing release.
- Pause Docker builds by default until the repository enables them.

## [0.1.2]

- Build and verify the npm package and AMD64/ARM64 Docker images in GitHub Actions, with public release downloads and checksums.
- Document account setup, Windows PowerShell, Docker image installation, and MCP verification.

## [0.1.0]

- Standalone Telegram MCP server with dialog listing, message history and search, text and file sending, and attachment downloads.
- Interactive Telegram sign-in, npm-compatible CLI, and Docker image build.
