import { appendFileSync } from "node:fs";
import { createAssistantMessageEventStream } from "@oh-my-pi/pi-ai/compat";

function collectToolResult(messages) {
  if (!Array.isArray(messages)) return "";
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i];
    if (!message || message.role !== "toolResult") continue;
    const content = Array.isArray(message.content) ? message.content : [];
    return content
      .filter((block) => block && block.type === "text")
      .map((block) => block.text)
      .join("\n");
  }
  return "";
}

function baseOutput(model) {
  return {
    role: "assistant",
    content: [],
    api: model.api,
    provider: model.provider,
    model: model.id,
    usage: {
      input: 0,
      output: 0,
      cacheRead: 0,
      cacheWrite: 0,
      totalTokens: 0,
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
    },
    stopReason: "pending",
    timestamp: Date.now(),
  };
}

function finishWithText(stream, output, text) {
  const index = output.content.length;
  const block = { type: "text", text: "" };
  output.content.push(block);
  stream.push({ type: "text_start", contentIndex: index, partial: output });
  block.text = text;
  stream.push({ type: "text_delta", contentIndex: index, delta: text, partial: output });
  stream.push({ type: "text_end", contentIndex: index, content: text, partial: output });
  output.stopReason = "stop";
  stream.push({ type: "done", reason: "stop", message: output });
  stream.end();
}

function finishWithToolCall(stream, output, name, args) {
  const index = output.content.length;
  const call = { type: "toolCall", id: "mock_call_1", name, arguments: args };
  output.content.push(call);
  stream.push({ type: "toolcall_start", contentIndex: index, partial: output });
  stream.push({
    type: "toolcall_delta",
    contentIndex: index,
    delta: JSON.stringify(args),
    partial: output,
  });
  stream.push({ type: "toolcall_end", contentIndex: index, toolCall: call, partial: output });
  output.stopReason = "toolUse";
  stream.push({ type: "done", reason: "toolUse", message: output });
  stream.end();
}

function streamMock(model, context) {
  const stream = createAssistantMessageEventStream();
  const output = baseOutput(model);

  (async () => {
    const logPath = process.env.MOCK_LOG;
    if (logPath) {
      appendFileSync(logPath, `${JSON.stringify({ messages: context.messages ?? [] })}\n`);
    }
    stream.push({ type: "start", partial: output });

    const toolResult = collectToolResult(context.messages);
    const toolName = process.env.MOCK_TOOL_NAME;
    if (!toolResult && toolName) {
      let args = {};
      if (process.env.MOCK_TOOL_ARGS) {
        args = JSON.parse(process.env.MOCK_TOOL_ARGS);
      }
      finishWithToolCall(stream, output, toolName, args);
      return;
    }

    const text = toolResult
      ? `TOOL_RESULT:\n${toolResult}\nMOCK_DONE`
      : "MOCK_DONE";
    finishWithText(stream, output, text);
  })().catch((error) => {
    output.stopReason = "error";
    output.errorMessage = error instanceof Error ? error.message : String(error);
    stream.push({ type: "error", reason: "error", error: output });
    stream.end();
  });

  return stream;
}

export default function mockModelExtension(pi) {
  pi.registerProvider("mock", {
    baseUrl: "http://127.0.0.1:9",
    apiKey: "mock-key",
    api: "mock-completions",
    models: [
      {
        id: "mock-model",
        name: "Mock Model",
        reasoning: false,
        input: ["text"],
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        contextWindow: 128000,
        maxTokens: 4096,
      },
    ],
    streamSimple: streamMock,
  });
}
