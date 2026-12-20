import {
  createBoardActions,
  PROJECT_STATUS_TOOL_DESCRIPTION,
  PROJECT_STATUS_TOOL_PARAMETERS,
} from "./board-actions.js";

export function projectStatusExtension(pi, options = {}) {
  const actions = createBoardActions(options);

  pi.registerTool({
    name: "project_status",
    label: "Project Status",
    description: PROJECT_STATUS_TOOL_DESCRIPTION,
    promptSnippet:
      "List, upsert, or delete rows on the static file-backed project status board (not session todos)",
    promptGuidelines: [
      "Use project_status for standing project status rows; use the native todo tool for live session task lists.",
      "Keep project_status subjects in the form '<project>: <concise current state>' and put current detail in description.",
    ],
    parameters: PROJECT_STATUS_TOOL_PARAMETERS,
    async execute(_toolCallId, params = {}) {
      const result = actions.run(params);
      return {
        content: [{ type: "text", text: result.text }],
        details: result.details,
      };
    },
  });

  pi.registerCommand("project-status", {
    description: "Show the static project status board",
    handler: async (_args, ctx) => {
      const { text } = actions.show();
      if (ctx && ctx.ui && typeof ctx.ui.notify === "function") {
        ctx.ui.notify(text, "info");
      } else {
        process.stdout.write(`${text}\n`);
      }
    },
  });
}

export default projectStatusExtension;
