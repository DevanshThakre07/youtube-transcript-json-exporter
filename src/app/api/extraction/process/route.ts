import { NextResponse } from "next/server";
import type { TranscriptExport } from "@/lib/youtube";
import {
  ensureOutputDir,
  extractStartupInsights,
  sanitizeOutputFilename,
} from "@/lib/startup-extraction";
import fs from "fs/promises";
import path from "path";

export async function POST(request: Request) {
  let body: { transcript?: TranscriptExport };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body." },
      { status: 400 },
    );
  }

  const { transcript } = body;

  if (
    !transcript ||
    typeof transcript.title !== "string" ||
    !Array.isArray(transcript.content)
  ) {
    return NextResponse.json(
      {
        error:
          "Request must include a valid transcript object with title and content.",
      },
      { status: 400 },
    );
  }

  try {
    const extraction = await extractStartupInsights(transcript);

    await ensureOutputDir();

    const outputFilename = `${sanitizeOutputFilename(transcript.title)}.json`;
    const outputDir = path.join(process.cwd(), "specific-info");
    const outputPath = path.join(outputDir, outputFilename);

    await fs.writeFile(outputPath, JSON.stringify(extraction, null, 2), "utf-8");

    return NextResponse.json({
      outputFile: outputFilename,
      extraction,
    });
  } catch (error) {
    console.error("Extraction process error:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to process transcript extraction.",
      },
      { status: 500 },
    );
  }
}
