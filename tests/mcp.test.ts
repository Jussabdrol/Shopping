import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { handleMcpRequest } from "@/lib/mcp/handler";
import type { Queryable, RunReadOnly } from "@/lib/mcp/readOnlyDb";

const KEY = "test-key-0123456789abcdef0123456789abcdef";
// 27 December 2026, 08:00 in Amsterdam.
const NOW = new Date("2026-12-27T07:00:00Z");

let db: PGlite;
const statements: string[] = [];

/** Same contract as production: every query runs in a READ ONLY transaction. */
const runReadOnly: RunReadOnly = async (fn) => {
  await db.exec("begin transaction read only");
  try {
    const recorder: Queryable = {
      query: async (text, params) => {
        statements.push(text);
        const result = await db.query(text, params as unknown[]);
        return { rows: result.rows as Record<string, unknown>[] };
      },
    };
    const result = await fn(recorder);
    await db.exec("commit");
    return result;
  } catch (err) {
    await db.exec("rollback");
    throw err;
  }
};

const deps = { runReadOnly, now: () => NOW };

function rpc(body: unknown, headers: Record<string, string> = {}) {
  return handleMcpRequest(
    new Request("http://localhost/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        ...headers,
      },
      body: JSON.stringify(body),
    }),
    deps
  );
}

const auth = { authorization: `Bearer ${KEY}` };

async function callTool(name: string) {
  const response = await rpc(
    { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: {} } },
    auth
  );
  expect(response.status).toBe(200);
  const payload = await response.json();
  expect(payload.result.isError).toBeFalsy();
  const text: string = payload.result.content[0].text;
  return { text, data: JSON.parse(text) };
}

async function seed() {
  await db.exec(`
    insert into weeks (id, week_num) values
      ('00000000-0000-0000-0000-000000000001', 1),
      ('00000000-0000-0000-0000-000000000002', 2),
      ('00000000-0000-0000-0000-000000000003', 3);

    -- Week 1: one dish, and all seven days ticked off, so the week is over.
    insert into ingredients (week_id, day_key, name, category, created_at) values
      ('00000000-0000-0000-0000-000000000001', 'Maandag', 'Soep', 'dry', '2026-12-01T10:00:00Z');
    insert into checked_days (week_id, day_key) values
      ('00000000-0000-0000-0000-000000000001', 'Maandag'),
      ('00000000-0000-0000-0000-000000000001', 'Dinsdag'),
      ('00000000-0000-0000-0000-000000000001', 'Woensdag'),
      ('00000000-0000-0000-0000-000000000001', 'Donderdag'),
      ('00000000-0000-0000-0000-000000000001', 'Vrijdag'),
      ('00000000-0000-0000-0000-000000000001', 'Zaterdag'),
      ('00000000-0000-0000-0000-000000000001', 'Zondag');

    -- Week 2: four dishes, two done. "general" is household stuff, not a dish.
    insert into ingredients (week_id, day_key, name, category, created_at) values
      ('00000000-0000-0000-0000-000000000002', 'Maandag',   'Pasta',       'dry',        '2026-12-20T10:00:00Z'),
      ('00000000-0000-0000-0000-000000000002', 'Maandag',   'Gehakt',      'meats',      '2026-12-20T10:01:00Z'),
      ('00000000-0000-0000-0000-000000000002', 'Dinsdag',   'Zalm',        'meats',      '2026-12-20T10:02:00Z'),
      ('00000000-0000-0000-0000-000000000002', 'Donderdag', 'Kip',         'meats',      '2026-12-20T10:03:00Z'),
      ('00000000-0000-0000-0000-000000000002', 'Donderdag', 'Rijst',       'dry',        '2026-12-20T10:04:00Z'),
      ('00000000-0000-0000-0000-000000000002', 'Donderdag', 'Broccoli',    'vegetables', '2026-12-20T10:05:00Z'),
      ('00000000-0000-0000-0000-000000000002', 'Zaterdag',  'Pizza',       'freezer',    '2026-12-20T10:06:00Z'),
      ('00000000-0000-0000-0000-000000000002', 'general',   'Wc-papier',   'cleaning',   '2026-12-20T10:07:00Z'),
      -- Same name and department as Monday's Pasta: one line on the shopping list.
      ('00000000-0000-0000-0000-000000000002', 'general',   'pasta',       'dry',        '2026-12-20T10:08:00Z'),
      -- Same name, other department: its own line.
      ('00000000-0000-0000-0000-000000000002', 'general',   'Kip',         'freezer',    '2026-12-20T10:09:00Z');
    -- Ticked off in the shopping list: Monday's Pasta and Gehakt.
    insert into checked_items (ingredient_id)
      select id from ingredients
       where week_id = '00000000-0000-0000-0000-000000000002'
         and day_key = 'Maandag';
    insert into checked_days (week_id, day_key) values
      ('00000000-0000-0000-0000-000000000002', 'Maandag'),
      ('00000000-0000-0000-0000-000000000002', 'Dinsdag');

    -- Week 3: planned ahead, nothing done yet.
    insert into ingredients (week_id, day_key, name, category, created_at) values
      ('00000000-0000-0000-0000-000000000003', 'Maandag', 'Curry', 'dry', '2026-12-26T10:00:00Z');
    insert into checked_items (ingredient_id)
      select id from ingredients where week_id = '00000000-0000-0000-0000-000000000003';

    insert into baby_categories (id, label, position) values
      ('10000000-0000-0000-0000-000000000001', 'Kamer',   1),
      ('10000000-0000-0000-0000-000000000002', 'Kleding', 2),
      ('10000000-0000-0000-0000-000000000003', 'Leeg',    3);

    insert into baby_items (category_id, title, note, position, done, done_at) values
      ('10000000-0000-0000-0000-000000000001', 'Bedje kopen',    'geheim notitie', 1, true,  '2026-12-26T19:30:00Z'),
      ('10000000-0000-0000-0000-000000000001', 'Commode',        '',               2, true,  '2026-12-01T09:00:00Z'),
      ('10000000-0000-0000-0000-000000000001', 'Lamp ophangen',  '',               3, false, null),
      -- 19 Dec 23:30 UTC is already 20 Dec in Amsterdam: just inside the window.
      ('10000000-0000-0000-0000-000000000002', 'Rompertjes',     '',               1, true,  '2026-12-19T23:30:00Z'),
      -- 19 Dec 22:30 UTC is still 19 Dec in Amsterdam: just outside.
      ('10000000-0000-0000-0000-000000000002', 'Slaapzak',       '',               2, true,  '2026-12-19T22:30:00Z'),
      ('10000000-0000-0000-0000-000000000002', 'Mutsjes',        '',               3, false, null);
  `);
}

beforeAll(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  const schema = fs.readFileSync(path.join(process.cwd(), "db", "schema.sql"), "utf8");
  await db.exec(schema);
  await seed();
});

afterAll(async () => {
  await db.close();
});

beforeEach(() => {
  process.env.MCP_API_KEY = KEY;
  statements.length = 0;
});

afterEach(() => {
  delete process.env.MCP_API_KEY;
});

describe("toegang", () => {
  const initialize = {
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "test", version: "1.0.0" },
    },
  };

  async function expectBare401(response: Response) {
    expect(response.status).toBe(401);
    expect(await response.text()).toBe("");
    expect(response.headers.get("www-authenticate")).toBeNull();
    expect(statements).toHaveLength(0);
  }

  it("geeft 401 zonder sleutel", async () => {
    await expectBare401(await rpc(initialize));
  });

  it("geeft 401 met een foute sleutel", async () => {
    await expectBare401(await rpc(initialize, { authorization: `Bearer ${KEY}x` }));
    await expectBare401(await rpc(initialize, { authorization: "Bearer fout" }));
    await expectBare401(await rpc(initialize, { authorization: KEY }));
    await expectBare401(await rpc(initialize, { authorization: `Basic ${KEY}` }));
  });

  it("geeft 401 als MCP_API_KEY ontbreekt, leeg of te kort is", async () => {
    delete process.env.MCP_API_KEY;
    await expectBare401(await rpc(initialize, auth));
    await expectBare401(await rpc(initialize, { authorization: "Bearer " }));

    process.env.MCP_API_KEY = "";
    await expectBare401(await rpc(initialize, { authorization: "Bearer " }));

    process.env.MCP_API_KEY = "kort";
    await expectBare401(await rpc(initialize, { authorization: "Bearer kort" }));
  });

  it("accepteert de sleutel ook in de header x-api-key, zonder Bearer", async () => {
    const ok = await rpc(initialize, { "x-api-key": KEY });
    expect(ok.status).toBe(200);
    expect((await ok.json()).result.serverInfo.name).toBe("slim-boodschappen");

    await expectBare401(await rpc(initialize, { "x-api-key": `${KEY}x` }));
    await expectBare401(await rpc(initialize, { "x-api-key": `Bearer ${KEY}` }));
    await expectBare401(await rpc(initialize, { "x-api-key": "" }));
    // A wrong key in one header does not block a right key in the other.
    expect((await rpc(initialize, { authorization: "Bearer fout", "x-api-key": KEY })).status).toBe(200);

    delete process.env.MCP_API_KEY;
    await expectBare401(await rpc(initialize, { "x-api-key": KEY }));
    await expectBare401(await rpc(initialize, { "x-api-key": "" }));
    process.env.MCP_API_KEY = "kort";
    await expectBare401(await rpc(initialize, { "x-api-key": "kort" }));
  });

  it("geeft ook 401 op andere methodes zonder sleutel", async () => {
    for (const method of ["GET", "DELETE", "PUT", "OPTIONS"]) {
      const response = await handleMcpRequest(
        new Request("http://localhost/mcp", { method }),
        deps
      );
      await expectBare401(response);
    }
  });

  it("laat met de juiste sleutel alleen POST toe", async () => {
    const response = await handleMcpRequest(
      new Request("http://localhost/mcp", { method: "GET", headers: auth }),
      deps
    );
    expect(response.status).toBe(405);
  });

  it("beantwoordt initialize met de juiste sleutel, zonder sessie", async () => {
    const response = await rpc(initialize, auth);
    expect(response.status).toBe(200);
    expect(response.headers.get("mcp-session-id")).toBeNull();
    const payload = await response.json();
    expect(payload.result.serverInfo.name).toBe("slim-boodschappen");
    expect(JSON.stringify(payload)).not.toContain(KEY);
  });
});

describe("tools", () => {
  it("biedt precies drie tools aan, alle alleen-lezen en in het Nederlands", async () => {
    const response = await rpc({ jsonrpc: "2.0", id: 2, method: "tools/list" }, auth);
    expect(response.status).toBe(200);
    const { result } = await response.json();
    const tools = result.tools as {
      name: string;
      description: string;
      annotations: { readOnlyHint: boolean; destructiveHint: boolean };
    }[];
    expect(tools.map((t) => t.name).sort()).toEqual([
      "baby_voortgang",
      "open_boodschappen",
      "open_gerechten",
    ]);
    for (const tool of tools) {
      expect(tool.annotations.readOnlyHint).toBe(true);
      expect(tool.annotations.destructiveHint).toBe(false);
      expect(tool.description).toMatch(/Leest alleen/);
    }
  });

  it("open_gerechten: de open gerechten van de eerste week die nog niet helemaal is afgevinkt", async () => {
    const { text, data } = await callTool("open_gerechten");
    expect(data).toEqual({
      week: 2,
      gepland: 4,
      gedaan: 2,
      open: 2,
      open_gerechten: [
        { dag: "Donderdag", naam: "Kip, Rijst, Broccoli", aantal_ingredienten: 3 },
        { dag: "Zaterdag", naam: "Pizza", aantal_ingredienten: 1 },
      ],
    });
    // Compact JSON: no line breaks or indentation.
    expect(text).toBe(JSON.stringify(data));
    expect(text).not.toContain("Wc-papier");
  });

  it("open_boodschappen: wat er in dezelfde week nog niet is afgestreept", async () => {
    const { text, data } = await callTool("open_boodschappen");
    expect(data).toEqual({
      week: 2,
      totaal: 9,
      afgevinkt: 2,
      open: 7,
      open_boodschappen: [
        { naam: "Broccoli", afdeling: "Groenten", aantal: 1 },
        { naam: "Zalm", afdeling: "Vlees", aantal: 1 },
        { naam: "Kip", afdeling: "Vlees", aantal: 1 },
        { naam: "Rijst", afdeling: "Droge voeding", aantal: 1 },
        { naam: "Pizza", afdeling: "Vriezer", aantal: 1 },
        { naam: "Kip", afdeling: "Vriezer", aantal: 1 },
        { naam: "Wc-papier", afdeling: "Schoonmaak & overig", aantal: 1 },
      ],
    });
    expect(text).toBe(JSON.stringify(data));
    // Ticked off (Pasta counts twice, as one line), and other weeks.
    expect(text).not.toMatch(/pasta|Gehakt|Soep|Curry/i);
  });

  it("de huidige week is de eerste week waarin nog niet alle dagen zijn afgevinkt", async () => {
    // Untick an empty day of week 1: it is the current week again, even
    // though its only dish is done and week 2 still has dishes to eat.
    const zondag = `week_id = '00000000-0000-0000-0000-000000000001' and day_key = 'Zondag'`;
    await db.exec(`delete from checked_days where ${zondag}`);
    try {
      expect((await callTool("open_gerechten")).data).toEqual({
        week: 1,
        gepland: 1,
        gedaan: 1,
        open: 0,
        open_gerechten: [],
      });
      expect((await callTool("open_boodschappen")).data).toEqual({
        week: 1,
        totaal: 1,
        afgevinkt: 0,
        open: 1,
        open_boodschappen: [{ naam: "Soep", afdeling: "Droge voeding", aantal: 1 }],
      });
    } finally {
      await db.exec(
        `insert into checked_days (week_id, day_key)
         values ('00000000-0000-0000-0000-000000000001', 'Zondag')`
      );
    }
    expect((await callTool("open_gerechten")).data.week).toBe(2);
    expect((await callTool("open_boodschappen")).data.week).toBe(2);
  });

  it("baby_voortgang: totaal, per categorie en de laatste 7 dagen in Amsterdamse tijd", async () => {
    const { text, data } = await callTool("baby_voortgang");
    expect(data).toEqual({
      peildatum: "2026-12-27",
      tijdzone: "Europe/Amsterdam",
      afgevinkt: 4,
      totaal: 6,
      open: 2,
      per_categorie: [
        { categorie: "Kamer", afgevinkt: 2, totaal: 3 },
        { categorie: "Kleding", afgevinkt: 2, totaal: 3 },
        { categorie: "Leeg", afgevinkt: 0, totaal: 0 },
      ],
      laatste_7_dagen: {
        sinds: "2026-12-20",
        aantal: 2,
        items: [
          { titel: "Bedje kopen", categorie: "Kamer", afgevinkt_op: "2026-12-26" },
          { titel: "Rompertjes", categorie: "Kleding", afgevinkt_op: "2026-12-20" },
        ],
      },
    });
    expect(text).toBe(JSON.stringify(data));
    expect(text).not.toContain("geheim notitie");
  });

  it("voert alleen SELECT-queries uit en laat de data ongemoeid", async () => {
    const count = async () =>
      (
        await db.query(
          `select (select count(*) from weeks) + (select count(*) from ingredients)
                + (select count(*) from checked_days) + (select count(*) from checked_items)
                + (select count(*) from baby_items) + (select count(*) from baby_categories)
                + (select count(*) from baby_settings) as n`
        )
      ).rows[0];
    const before = await count();

    await callTool("open_gerechten");
    await callTool("open_boodschappen");
    await callTool("baby_voortgang");

    expect(statements.length).toBeGreaterThan(0);
    for (const sql of statements) {
      expect(sql.trim().toLowerCase().startsWith("select")).toBe(true);
      expect(sql).not.toMatch(/\b(insert|update|delete|drop|alter|create|truncate)\b/i);
    }
    expect(await count()).toEqual(before);
  });

  it("schrijven is binnen de alleen-lezen transactie onmogelijk", async () => {
    await expect(
      runReadOnly((q) => q.query(`insert into weeks (week_num) values (99)`))
    ).rejects.toThrow(/read-only/i);
  });

  it("meldt een fout zonder details als de database faalt", async () => {
    const failing = {
      now: () => NOW,
      runReadOnly: (async () => {
        throw new Error("connection to 10.0.0.5 failed: password=hunter2");
      }) as RunReadOnly,
    };
    const response = await handleMcpRequest(
      new Request("http://localhost/mcp", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          ...auth,
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 3,
          method: "tools/call",
          params: { name: "open_gerechten", arguments: {} },
        }),
      }),
      failing
    );
    const payload = await response.json();
    expect(payload.result.isError).toBe(true);
    expect(JSON.stringify(payload)).not.toContain("hunter2");
  });
});
