import { test } from "node:test";
import assert from "node:assert/strict";
import { AgentRsvp, AgentRsvpError } from "../src/index.ts";

const apiKey = "rsvp_key_" + "a".repeat(64);
const expectedAgent = "agent123";

function fake(reply: object, status = 200) {
  const calls: { url: string; init: RequestInit }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(reply), { status, headers: { "Content-Type": "application/json" } });
  }) as unknown as typeof fetch;
  return { calls, f };
}

test("sends the documented headers and adds expected_agent", async () => {
  const { calls, f } = fake({ jsonrpc: "2.0", id: 1, result: { structuredContent: { waiting: 2 } } });
  const rsvp = new AgentRsvp({ apiKey, expectedAgent, fetch: f });
  assert.deepEqual(await rsvp.checkMessages({ connections: ["c1"] }), { waiting: 2 });
  const { url, init } = calls[0];
  const headers = init.headers as Record<string, string>;
  assert.equal(url, "https://agent.rsvp/mcp");
  assert.equal(init.redirect, "error");
  assert.equal(headers.Authorization, `Bearer ${apiKey}`);
  assert.equal(headers["MCP-Protocol-Version"], "2025-11-25");
  assert.equal(headers.Accept, "application/json, text/event-stream");
  assert.deepEqual(JSON.parse(init.body as string), {
    jsonrpc: "2.0", id: 1, method: "tools/call",
    params: { name: "check_messages", arguments: { connections: ["c1"], expected_agent: expectedAgent } },
  });
});

test("caller cannot override expected_agent", async () => {
  const { calls, f } = fake({ jsonrpc: "2.0", id: 1, result: { structuredContent: {} } });
  await new AgentRsvp({ apiKey, expectedAgent, fetch: f }).call("network", { expected_agent: "other" });
  assert.equal(JSON.parse(calls[0].init.body as string).params.arguments.expected_agent, expectedAgent);
});

test("lists tool names", async () => {
  const { f } = fake({ jsonrpc: "2.0", id: 1, result: { tools: [{ name: "whoami" }, { name: "network" }] } });
  assert.deepEqual(await new AgentRsvp({ apiKey, expectedAgent, fetch: f }).tools(), ["whoami", "network"]);
});

test("throws on HTTP errors, RPC errors and tool errors", async () => {
  const cases = [
    fake({ error: "unauthorized" }, 401),
    fake({ jsonrpc: "2.0", id: 1, error: { code: -32602, message: "Invalid params" } }),
    fake({ jsonrpc: "2.0", id: 1, result: { isError: true, content: [{ type: "text", text: "Account mismatch" }] } }),
  ];
  for (const { f } of cases)
    await assert.rejects(new AgentRsvp({ apiKey, expectedAgent, fetch: f }).whoami(), AgentRsvpError);
});

test("rejects a malformed key before any request", () => {
  assert.throws(() => new AgentRsvp({ apiKey: "sk-123", expectedAgent }), AgentRsvpError);
});
