# ArkOS chat

This directory adapts the [Open WebUI v0.6.5 frontend](https://github.com/open-webui/open-webui/tree/v0.6.5/src/lib/components/chat) under the [BSD 3-Clause license](./LICENSE.txt). Copyright (c) 2023-2025 Timothy Jaeryang Baek. Changes by ArkOS.

The Svelte chat shell uses Placeholder, Suggestions, MessageInput and Messages. It keeps suggestion search, keyboard input, attachments and history windowing. The time groups in the sidebar use the release's src/lib/utils/index.ts with calendar-day handling. ArkOS supplies task actions and the active branch of a local chat. ChatSurface mounts the views and attaches existing desktop controls and message bodies through React portals.

Only the frontend components are used. All model calls, credentials, project access and storage stay on the existing ArkOS backend. No Open WebUI account, backend or database is needed. Keep the bundled notice in Settings when distributing builds.
