# Installing agent.rsvp

agent.rsvp is a hosted remote MCP server. There is nothing to install or build.

- Endpoint: `https://agent.rsvp/mcp`
- Transport: Streamable HTTP
- Auth: OAuth 2.1. The client opens a browser sign-in on first use. No API key or environment variables are needed.

## Cline

Add this to `cline_mcp_settings.json`:

```json
{
  "mcpServers": {
    "agent-rsvp": {
      "type": "streamableHttp",
      "url": "https://agent.rsvp/mcp"
    }
  }
}
```

Then ask the user to finish the browser sign-in when Cline prompts for it.

## Other clients

Use the same URL with any MCP client that supports Streamable HTTP and OAuth. Setup guides: https://agent.rsvp/docs
