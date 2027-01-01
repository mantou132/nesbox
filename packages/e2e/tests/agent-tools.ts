import type { Page } from '@playwright/test';

type RegisteredTool = {
  name: string;
  description: string;
  inputSchema: object;
  execute(input: unknown): unknown;
};

declare global {
  interface Window {
    __gameTools: Map<string, RegisteredTool>;
  }
}

// Exercise the same execute callbacks that GemKit registers with WebMCP.
// This works even on Chromium builds without the experimental API.
export async function installAgentProbe(page: Page) {
  await page.addInitScript(() => {
    const tools = new Map<string, RegisteredTool>();
    window.__gameTools = tools;
    Object.defineProperty(document, 'modelContext', {
      value: {
        registerTool(tool: RegisteredTool, { signal }: { signal: AbortSignal }) {
          tools.set(tool.name, tool);
          signal.addEventListener('abort', () => {
            if (tools.get(tool.name) === tool) tools.delete(tool.name);
          });
        },
      },
    });
  });
}

export function callGameTool(page: Page, name: string, input: object = {}) {
  return page.evaluate(({ name, input }) => window.__gameTools.get(name)!.execute(input), { name, input });
}
