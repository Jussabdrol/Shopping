import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { babyVoortgang, openGerechten } from "./queries";
import { DatabaseUnavailableError, type RunReadOnly } from "./readOnlyDb";

export type McpDeps = {
  runReadOnly: RunReadOnly;
  now: () => Date;
};

const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

function ok(data: unknown) {
  // Compact JSON: no indentation, no extra whitespace.
  return { content: [{ type: "text" as const, text: JSON.stringify(data) }] };
}

function fail(err: unknown) {
  const text =
    err instanceof DatabaseUnavailableError
      ? err.message
      : "De gegevens konden niet worden opgehaald.";
  if (!(err instanceof DatabaseUnavailableError)) {
    console.error("MCP tool failed:", err instanceof Error ? err.message : "unknown error");
  }
  return { content: [{ type: "text" as const, text }], isError: true };
}

/** A fresh server per request: the endpoint is stateless. */
export function createMcpServer(deps: McpDeps): McpServer {
  const server = new McpServer({ name: "slim-boodschappen", version: "1.0.0" });

  server.registerTool(
    "open_gerechten",
    {
      title: "Open gerechten deze week",
      description:
        "Geeft de gerechten uit het huidige weekmenu van Slim Boodschappen die nog niet zijn afgevinkt, dus wat er nog gegeten kan worden. Per gerecht de dag en de naam (de ingrediënten van die dag, zoals de app ze toont), plus hoeveel gerechten van de week gepland, gedaan en nog open zijn. Leest alleen; wijzigt niets.",
      annotations: { title: "Open gerechten deze week", ...READ_ONLY },
    },
    async () => {
      try {
        return ok(await deps.runReadOnly((db) => openGerechten(db)));
      } catch (err) {
        return fail(err);
      }
    }
  );

  server.registerTool(
    "baby_voortgang",
    {
      title: "Voortgang babylijst",
      description:
        "Geeft de stand van de babylijst in Slim Boodschappen: hoeveel punten zijn afgevinkt van het totaal, hetzelfde per categorie, en welke punten in de laatste 7 dagen zijn afgevinkt. Datums in tijdzone Europe/Amsterdam. Leest alleen; wijzigt niets.",
      annotations: { title: "Voortgang babylijst", ...READ_ONLY },
    },
    async () => {
      try {
        return ok(await deps.runReadOnly((db) => babyVoortgang(db, deps.now())));
      } catch (err) {
        return fail(err);
      }
    }
  );

  return server;
}
