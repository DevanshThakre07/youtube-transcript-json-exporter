import { NextResponse } from "next/server";
import {
  listExtractedFiles,
  listSourceTranscriptFiles,
} from "@/lib/startup-extraction";

export async function GET() {
  try {
    const [sourceFiles, extractedFiles] = await Promise.all([
      listSourceTranscriptFiles(),
      listExtractedFiles(),
    ]);

    return NextResponse.json({
      sourceFiles,
      extractedFiles,
      sourceCount: sourceFiles.length,
      extractedCount: extractedFiles.length,
    });
  } catch (error) {
    console.error("Extraction files list error:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to list extraction files.",
      },
      { status: 500 },
    );
  }
}
