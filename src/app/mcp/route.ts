import { NextResponse } from "next/server";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { requireBearerUser } from "@/lib/auth";
import { createTwiggyMcpServer } from "@/lib/mcp-server";
import { formatErrorResponse, TwiggyError } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
      "Access-Control-Allow-Headers":
        "Content-Type, Authorization, Mcp-Session-Id, Last-Event-ID, mcp-protocol-version",
      "Access-Control-Expose-Headers": "Mcp-Session-Id",
    },
  });
}

async function handleMcp(req: Request): Promise<Response> {
  try {
    const user = await requireBearerUser(req);
    const server = createTwiggyMcpServer(user);
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined, // stateless mode for Vercel serverless & universal client compatibility
      enableJsonResponse: true,
    });

    await server.connect(transport);
    try {
      const response = await transport.handleRequest(req);
      return response;
    } finally {
      await transport.close().catch(() => {});
      await server.close().catch(() => {});
    }
  } catch (err) {
    if (err instanceof TwiggyError && err.status === 401) {
      return new NextResponse(
        JSON.stringify({
          jsonrpc: "2.0",
          error: { code: -32001, message: err.message },
          id: null,
        }),
        {
          status: 401,
          headers: {
            "Content-Type": "application/json",
            "WWW-Authenticate": 'Bearer realm="twiggy-genie-mcp"',
          },
        }
      );
    }
    const { status, body } = formatErrorResponse(err);
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        error: { code: -32603, message: body.error, data: body },
        id: null,
      },
      { status }
    );
  }
}

export async function POST(req: Request) {
  return handleMcp(req);
}

export async function GET(req: Request) {
  return handleMcp(req);
}

export async function DELETE(req: Request) {
  return handleMcp(req);
}
