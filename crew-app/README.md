# RSS Rescue Crew

An app page, agent and skill for investigating unhealthy feeds using rsspresso's MCP server. The page opens an owner-controlled investigation draft; the agent checks health and discovers candidate feeds, and asks before making catalog or subscription changes.

This directory is a development draft for a separate Kiro Crew App repository. It has not yet been installed or tested in a running Kiro Crew host.

## Prerequisites

- Kiro Crew and an rsspresso API token.
- Configure the rsspresso remote MCP server through Kiro Crew's Integrations (MCP) page, using `https://api.rsspresso.kumagaias.com/mcp` and an `Authorization: Bearer …` header. Keep the token out of Git and shared configuration.

## Local installation

After installing Kiro Crew, install this directory with `kirocrew app install /absolute/path/to/crew-app`, review and trust the app, and enable `rss-rescue-crew`. Open the RSS Rescue page and start an investigation. The app requires a host supporting `useChatLauncher().createChat` (App Kit seam level 10). Verify that the rsspresso tools are available before using it. Consult the Kiro Crew App Kit documentation for the installed host version.

For the Kiroween bonus, the finished app must also be placed in a separate public GitHub repository and submitted with the required description. No repository is published by this draft.
