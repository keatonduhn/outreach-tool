# Outreach MCP

A Model Context Protocol (MCP) server for tracking Instagram DM brand outreach campaigns. Log messages, monitor reply rates, update statuses, and export reports — all from within Claude.

---

## Architecture

```mermaid
graph TD
    A[Claude Desktop / Claude Code] -->|stdio transport| B[MCP Server\noutreach-mcp/index.js]

    B --> C[log_outreach]
    B --> D[list_outreach]
    B --> E[update_status]
    B --> F[delete_entry]
    B --> G[get_stats]
    B --> H[export_csv]

    C --> I[loadData / saveData]
    D --> I
    E --> I
    F --> I
    G --> I
    H --> J[Write CSV to disk]

    I --> K[(~/.claude/outreach-data.json)]
    J --> L[(~/outreach-export-YYYY-MM-DD.csv)]
```

---

## Tools

| Tool | Required Params | Optional Params | Purpose |
|------|----------------|-----------------|---------|
| `log_outreach` | `handle`, `message` | `notes` | Save a new DM outreach entry |
| `list_outreach` | — | `status`, `search`, `limit` | List and filter outreach entries |
| `update_status` | `id`, `status` | — | Change the status of an entry |
| `delete_entry` | `id` | — | Remove an entry |
| `get_stats` | — | — | View reply rates and campaign stats |
| `export_csv` | — | `output_path` | Export all data to a CSV file |

**Status values:** `sent` → `replied` → `followup` → `closed`

---

## Data Flow

```mermaid
sequenceDiagram
    actor User
    participant IG as Instagram
    participant Claude
    participant MCP as MCP Server
    participant DB as outreach-data.json

    User->>IG: Send DM to brand
    User->>Claude: log_outreach(handle, message)
    Claude->>MCP: call tool
    MCP->>DB: append entry {status: "sent"}
    MCP-->>Claude: Entry saved

    IG-->>User: Brand replies
    User->>Claude: update_status(id, "replied")
    Claude->>MCP: call tool
    MCP->>DB: update entry status
    MCP-->>Claude: Status updated

    User->>Claude: get_stats()
    Claude->>MCP: call tool
    MCP->>DB: read all entries
    MCP-->>Claude: reply rate, totals

    User->>Claude: export_csv()
    Claude->>MCP: call tool
    MCP-->>User: CSV file written to disk
```

---

## Data Model

```mermaid
erDiagram
    OUTREACH_ENTRY {
        number id PK "timestamp (Date.now())"
        string handle "Instagram handle e.g. @brand"
        string message "Full DM text sent"
        string notes "Optional brand notes"
        string date "Formatted e.g. Mar 26, 2026"
        string status "sent | replied | followup | closed"
    }
```

---

## Setup

### Install dependencies

```bash
cd outreach-mcp
npm install
```

### Configure in Claude Desktop

Add to your Claude Desktop config (`~/Library/Application Support/Claude/claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "outreach": {
      "command": "node",
      "args": ["/path/to/outreach-tool/outreach-mcp/index.js"]
    }
  }
}
```

### Configure in Claude Code

```bash
claude mcp add outreach node /path/to/outreach-tool/outreach-mcp/index.js
```

---

## Storage

| File | Purpose |
|------|---------|
| `~/.claude/outreach-data.json` | All outreach entries (auto-created) |
| `~/outreach-export-YYYY-MM-DD.csv` | CSV export (created on demand) |
