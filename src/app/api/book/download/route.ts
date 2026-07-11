import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { getBookOutputDir } from "@/lib/book-extraction";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const filename = searchParams.get("file");

  if (!filename || !filename.endsWith(".json")) {
    return NextResponse.json(
      { error: "A valid JSON filename is required." },
      { status: 400 },
    );
  }

  if (filename.includes("..") || filename.includes("/")) {
    return NextResponse.json({ error: "Invalid filename." }, { status: 400 });
  }

  try {
    const filePath = path.join(getBookOutputDir(), filename);
    const content = await fs.readFile(filePath, "utf-8");

    return new NextResponse(content, {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Book JSON file not found." },
      { status: 404 },
    );
  }
}
