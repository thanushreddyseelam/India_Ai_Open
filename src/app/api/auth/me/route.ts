import { NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { getUserPreferenceMemory } from "@/lib/commerce";
import { formatErrorResponse } from "@/lib/errors";

export async function GET(req: Request) {
  try {
    const user = await authenticateRequest(req);
    if (!user) {
      return NextResponse.json({ user: null, memory: null });
    }
    const memory = await getUserPreferenceMemory(user);
    return NextResponse.json({ user, memory });
  } catch (err) {
    const { status, body } = formatErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
