import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import fs from "fs";
import path from "path";
import os from "os";

const DATA_FILE = path.join(os.homedir(), ".claude", "outreach-data.json");

function loadData() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      return JSON.parse(fs.readFileSync(DATA_FILE, "utf-8"));
    }
  } catch {}
  return [];
}

function saveData(data) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

const server = new McpServer({ name: "outreach", version: "1.0.0" });

// ── Log outreach ─────────────────────────────────────────────────────────────
server.tool(
  "log_outreach",
  "Save an outreach entry after sending a DM to a brand",
  {
    handle:  z.string().describe("Instagram handle, e.g. @brandname"),
    message: z.string().describe("The exact DM that was sent"),
    notes:   z.string().optional().describe("Optional notes about the brand"),
  },
  async ({ handle, message, notes }) => {
    const data = loadData();
    const entry = {
      id: Date.now(),
      handle,
      message,
      notes: notes || "",
      date: new Date().toLocaleDateString("en-US", {
        month: "short", day: "numeric", year: "numeric",
      }),
      status: "sent",
    };
    data.unshift(entry);
    saveData(data);
    return {
      content: [{ type: "text", text: `Logged outreach to ${handle} (ID: ${entry.id})` }],
    };
  }
);

// ── List outreach ─────────────────────────────────────────────────────────────
server.tool(
  "list_outreach",
  "List logged outreach entries, optionally filtered by status or handle search",
  {
    status: z
      .enum(["sent", "replied", "followup", "closed", "all"])
      .optional()
      .describe("Filter by status (default: all)"),
    search: z.string().optional().describe("Search by handle"),
    limit:  z.number().optional().describe("Max entries to return (default: 50)"),
  },
  async ({ status, search, limit = 50 }) => {
    let data = loadData();
    if (status && status !== "all") data = data.filter((e) => e.status === status);
    if (search) data = data.filter((e) => e.handle.toLowerCase().includes(search.toLowerCase()));
    data = data.slice(0, limit);

    if (data.length === 0) {
      return { content: [{ type: "text", text: "No entries found." }] };
    }

    const lines = data
      .map(
        (e) =>
          `[ID ${e.id}] ${e.handle}  |  ${e.status.toUpperCase()}  |  ${e.date}\n` +
          `  "${e.message.slice(0, 100)}${e.message.length > 100 ? "…" : ""}"` +
          (e.notes ? `\n  Notes: ${e.notes}` : "")
      )
      .join("\n\n");

    return { content: [{ type: "text", text: lines }] };
  }
);

// ── Update status ─────────────────────────────────────────────────────────────
server.tool(
  "update_status",
  "Update the status of an outreach entry",
  {
    id:     z.number().describe("Entry ID (from list_outreach)"),
    status: z.enum(["sent", "replied", "followup", "closed"]).describe("New status"),
  },
  async ({ id, status }) => {
    const data = loadData();
    const entry = data.find((e) => e.id === id);
    if (!entry) {
      return { content: [{ type: "text", text: `No entry found with ID ${id}` }] };
    }
    entry.status = status;
    saveData(data);
    return { content: [{ type: "text", text: `Updated ${entry.handle} → ${status}` }] };
  }
);

// ── Delete entry ──────────────────────────────────────────────────────────────
server.tool(
  "delete_entry",
  "Delete an outreach entry by ID",
  {
    id: z.number().describe("Entry ID to delete"),
  },
  async ({ id }) => {
    let data = loadData();
    const entry = data.find((e) => e.id === id);
    if (!entry) {
      return { content: [{ type: "text", text: `No entry found with ID ${id}` }] };
    }
    data = data.filter((e) => e.id !== id);
    saveData(data);
    return { content: [{ type: "text", text: `Deleted entry for ${entry.handle}` }] };
  }
);

// ── Get stats ─────────────────────────────────────────────────────────────────
server.tool(
  "get_stats",
  "Get outreach statistics: total sent, reply rate, follow-ups",
  {},
  async () => {
    const data = loadData();
    const total    = data.length;
    const replied  = data.filter((e) => e.status === "replied").length;
    const followup = data.filter((e) => e.status === "followup").length;
    const closed   = data.filter((e) => e.status === "closed").length;
    const rate     = total > 0 ? ((replied / total) * 100).toFixed(1) : "0";

    const text = [
      `Total sent:  ${total}`,
      `Replied:     ${replied}  (${rate}% reply rate)`,
      `Follow up:   ${followup}`,
      `Closed:      ${closed}`,
    ].join("\n");

    return { content: [{ type: "text", text }] };
  }
);

// ── Export CSV ────────────────────────────────────────────────────────────────
server.tool(
  "export_csv",
  "Export all outreach data to a CSV file on disk",
  {
    output_path: z
      .string()
      .optional()
      .describe("Full file path for the CSV (default: ~/outreach-export-<date>.csv)"),
  },
  async ({ output_path }) => {
    const data = loadData();
    if (data.length === 0) {
      return { content: [{ type: "text", text: "No data to export." }] };
    }

    const outPath =
      output_path ||
      path.join(os.homedir(), `outreach-export-${new Date().toISOString().slice(0, 10)}.csv`);

    const rows = [["Handle", "Message", "Date", "Status", "Notes"]];
    data.forEach((e) =>
      rows.push([
        e.handle,
        `"${e.message.replace(/"/g, '""')}"`,
        e.date,
        e.status,
        `"${(e.notes || "").replace(/"/g, '""')}"`,
      ])
    );

    fs.writeFileSync(outPath, rows.map((r) => r.join(",")).join("\n"));
    return {
      content: [{ type: "text", text: `Exported ${data.length} entries to ${outPath}` }],
    };
  }
);

// ── Start ─────────────────────────────────────────────────────────────────────
const transport = new StdioServerTransport();
await server.connect(transport);
