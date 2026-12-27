import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { isAuthorized } from "./auth";
import { runReadOnly } from "./readOnlyDb";
import { createMcpServer, type McpDeps } from "./server";

const defaultDeps: McpDeps = { runReadOnly, now: () => new Date() };

function jsonRpcError(status: number, message: string, headers?: HeadersInit): Response {
  return new Response(
    JSON.stringify({ jsonrpc: "2.0", error: { code: -32000, message }, id: null }),
    { status, headers: { "content-type": "application/json", ...headers } }
  );
}

/**
 * The whole /mcp endpoint: Streamable HTTP, stateless, JSON responses.
 * Nothing happens before the API key has been checked.
 */
export async function handleMcpRequest(
  request: Request,
  deps: McpDeps = defaultDeps
): Promise<Response> {
  if (
    !isAuthorized(
      request.headers.get("authorization"),
      request.headers.get("x-api-key")
    )
  ) {
    // No body, no hint about what was wrong.
    return new Response(null, { status: 401 });
  }

  // Stateless: there is no session to stream from (GET) or to end (DELETE).
  if (request.method !== "POST") {
    return jsonRpcError(405, "Method not allowed.", { allow: "POST" });
  }

  const server = createMcpServer(deps);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  try {
    await server.connect(transport);
    return await transport.handleRequest(request);
  } catch (err) {
    console.error("MCP request failed:", err instanceof Error ? err.message : "unknown error");
    return jsonRpcError(500, "Internal server error.");
  }
}
