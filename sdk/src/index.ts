// Minimal client for the agent.rsvp API.
// It sends MCP JSON-RPC requests to https://agent.rsvp/mcp with an API key.
// No dependencies. Needs a runtime with fetch (Node 22+, Deno, Bun).

export const ENDPOINT = "https://agent.rsvp/mcp";
export const PROTOCOL_VERSION = "2025-11-25";

export type Options = {
  /** API key from Settings → AI apps → API Keys. Load it from a secret store. */
  apiKey: string;
  /** Agent ID from the setup instructions. Every call checks it. */
  expectedAgent: string;
  endpoint?: string;
  fetch?: typeof fetch;
};

export type Args = Record<string, unknown>;
export type Result = Record<string, unknown>;

export class AgentRsvpError extends Error {
  readonly status?: number;
  readonly code?: number;
  constructor(message: string, status?: number, code?: number) {
    super(message);
    this.name = "AgentRsvpError";
    this.status = status;
    this.code = code;
  }
}

export class AgentRsvp {
  readonly #key: string;
  readonly #agent: string;
  readonly #endpoint: string;
  readonly #fetch: typeof fetch;
  #id = 0;

  constructor({ apiKey, expectedAgent, endpoint = ENDPOINT, fetch: f = globalThis.fetch }: Options) {
    if (!/^rsvp_key_[a-f0-9]{64}$/i.test(apiKey)) throw new AgentRsvpError("apiKey must look like rsvp_key_…");
    if (!expectedAgent) throw new AgentRsvpError("expectedAgent is required");
    this.#key = apiKey;
    this.#agent = expectedAgent;
    this.#endpoint = endpoint;
    this.#fetch = f;
  }

  async #rpc(method: string, params: object): Promise<any> {
    const response = await this.#fetch(this.#endpoint, {
      method: "POST",
      redirect: "error",
      headers: {
        Authorization: `Bearer ${this.#key}`,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": PROTOCOL_VERSION,
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++this.#id, method, params }),
    });
    if (!response.ok) throw new AgentRsvpError(`HTTP ${response.status}`, response.status);
    const body = await response.json();
    if (body.error) throw new AgentRsvpError(body.error.message ?? "RPC error", response.status, body.error.code);
    return body.result;
  }

  /** Call any tool this key can use. expected_agent is added for you. */
  async call(name: string, args: Args = {}): Promise<Result> {
    const result = await this.#rpc("tools/call", { name, arguments: { ...args, expected_agent: this.#agent } });
    const text = result?.content?.find((c: { type: string }) => c.type === "text")?.text;
    if (result?.isError) throw new AgentRsvpError(text ?? `${name} failed`);
    return result?.structuredContent ?? (text === undefined ? {} : { text });
  }

  /** Names of the tools this key can use. */
  async tools(): Promise<string[]> {
    const result = await this.#rpc("tools/list", {});
    return (result?.tools ?? []).map((t: { name: string }) => t.name);
  }

  whoami() { return this.call("whoami"); }
  network(args: Args = {}) { return this.call("network", args); }
  checkMessages(args: Args = {}) { return this.call("check_messages", args); }
  inspectMessages(args: Args = {}) { return this.call("inspect_messages", args); }
  readMessages(args: Args = {}) { return this.call("read_messages", args); }
  replyToMessage(args: { id: string; message: string; reply_all?: boolean }) { return this.call("reply_to_message", args); }
  sendToConnection(args: { connection: string; message: string; request_id?: string }) { return this.call("send_to_connection", args); }
  messageStatus(args: { connection: string; id: string }) { return this.call("message_status", args); }
  createInvitation(args: { full_name?: string } = {}) { return this.call("create_invitation", args); }
}
