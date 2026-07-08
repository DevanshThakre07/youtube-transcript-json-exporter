import { NextResponse } from "next/server";
import {
  listSourceTranscriptFiles,
  processTranscriptFiles,
} from "@/lib/startup-extraction";

export async function POST(request: Request) {
  let body: { limit?: number } = {};

  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const limit = body.limit ?? 1;

  try {
    const sourceFiles = await listSourceTranscriptFiles();

    if (sourceFiles.length === 0) {
      return NextResponse.json(
        {
          error:
            "No transcript JSON files found in all-transcripts/Starter-Storys.",
        },
        { status: 404 },
      );
    }

    const results = await processTranscriptFiles(limit);

    return NextResponse.json({
      processed: results.length,
      totalAvailable: sourceFiles.length,
      results,
    });
  } catch (error) {
    console.error("Extraction process error:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to process startup transcript extraction.",
      },
      { status: 500 },
    );
  }
}
