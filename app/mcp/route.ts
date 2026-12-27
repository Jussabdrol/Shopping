import { handleMcpRequest } from "@/lib/mcp/handler";

// Remote MCP server for Claude (custom connector), read-only.
// Access: "Authorization: Bearer <MCP_API_KEY>" or "x-api-key: <MCP_API_KEY>".
// See lib/mcp/.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const handle = (request: Request) => handleMcpRequest(request);

export {
  handle as GET,
  handle as POST,
  handle as PUT,
  handle as PATCH,
  handle as DELETE,
  handle as OPTIONS,
};
