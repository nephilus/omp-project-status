import {
  deleteRow,
  formatBoard,
  formatRow,
  readBoard,
  resolveBoardPath,
  upsertRow,
  writeBoard,
} from "./board.js";

const TOOL_PARAMETERS = {
  type: "object",
  properties: {
    action: {
      type: "string",
      enum: ["list", "upsert", "delete"],
      description: "Board operation: list rows, upsert a row, or delete a row.",
    },
    id: {
      type: "integer",
      minimum: 1,
      description: "Existing row id to update or delete. Omit on upsert to create a new row.",
    },
    subject: {
      type: "string",
      description:
        "Row subject/status line, for example 'project-name: concise current state'. Required when creating a row.",
    },
    status: {
      type: "string",
      description: "Row status label. Defaults to 'pending' for a new row.",
    },
    description: {
      type: "string",
      description: "Current detail for the row.",
    },
    owner: {
      type: "string",
      description: "Optional owner for the row.",
    },
  },
  required: ["action"],
  additionalProperties: false,
};

function rowSummary(row) {
  return formatRow(row);
}

export function projectStatusExtension(pi, options = {}) {
  const getBoardPath = () =>
    resolveBoardPath({
      boardPath: options.boardPath,
      env: options.env ?? process.env,
    });

  pi.registerTool({
    name: "project_status",
    label: "Project Status",
    description:
      "Read or update a static, file-backed project status board. Rows carry id, subject/status line, current detail, and updated timestamp. This is for standing project rows, not live session todos.",
    promptSnippet:
      "List, upsert, or delete rows on the static file-backed project status board (not session todos)",
    promptGuidelines: [
      "Use project_status for standing project status rows; use the native todo tool for live session task lists.",
      "Keep project_status subjects in the form '<project>: <concise current state>' and put current detail in description.",
    ],
    parameters: TOOL_PARAMETERS,
    async execute(_toolCallId, params = {}) {
      const action = params.action;
      const boardPath = getBoardPath();

      if (action === "list") {
        const board = readBoard(boardPath);
        return {
          content: [{ type: "text", text: formatBoard(board, { path: boardPath }) }],
          details: {
            action,
            boardPath,
            count: board.rows.length,
            updatedAt: board.updatedAt,
            nextId: board.nextId,
            rows: board.rows,
          },
        };
      }

      if (action === "upsert") {
        const before = readBoard(boardPath);
        const now = new Date().toISOString();
        const { board, row, created } = upsertRow(
          before,
          {
            id: params.id,
            subject: params.subject,
            status: params.status,
            description: params.description,
            owner: params.owner,
          },
          { now },
        );
        const written = writeBoard(boardPath, board, { now });
        const verb = created ? "Created" : "Updated";
        return {
          content: [
            {
              type: "text",
              text: `${verb} row.\n${rowSummary(row)}\nBoard: ${boardPath} (${written.rows.length} ${
                written.rows.length === 1 ? "row" : "rows"
              })`,
            },
          ],
          details: {
            action,
            boardPath,
            created,
            row,
            count: written.rows.length,
            updatedAt: written.updatedAt,
          },
        };
      }

      if (action === "delete") {
        const before = readBoard(boardPath);
        const now = new Date().toISOString();
        const { board, deleted } = deleteRow(before, params.id, { now });
        const written = writeBoard(boardPath, board, { now });
        return {
          content: [
            {
              type: "text",
              text: `Deleted row.\n${rowSummary(deleted)}\nBoard: ${boardPath} (${written.rows.length} ${
                written.rows.length === 1 ? "row" : "rows"
              } remaining)`,
            },
          ],
          details: {
            action,
            boardPath,
            deleted,
            count: written.rows.length,
            updatedAt: written.updatedAt,
          },
        };
      }

      throw new Error(`Unknown project_status action: ${String(action)}`);
    },
  });

  pi.registerCommand("project-status", {
    description: "Show the static project status board",
    handler: async (_args, ctx) => {
      const boardPath = getBoardPath();
      const board = readBoard(boardPath);
      const text = formatBoard(board, { path: boardPath });
      if (ctx && ctx.ui && typeof ctx.ui.notify === "function") {
        ctx.ui.notify(text, "info");
      } else {
        process.stdout.write(`${text}\n`);
      }
    },
  });
}

export default projectStatusExtension;
