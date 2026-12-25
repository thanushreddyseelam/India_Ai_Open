import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { previewOrder } from "@/lib/commerce";
import { formatErrorResponse } from "@/lib/errors";

export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const preview = await previewOrder(user);
    return NextResponse.json(preview);
  } catch (err) {
    const { status, body } = formatErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
