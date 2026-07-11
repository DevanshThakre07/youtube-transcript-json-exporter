import { NextResponse } from "next/server";
import { processAndSaveBook } from "@/lib/book-extraction";

const MAX_FILE_SIZE = 50 * 1024 * 1024;

export async function POST(request: Request) {
  let formData: FormData;

  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Invalid form data." },
      { status: 400 },
    );
  }

  const file = formData.get("file");

  if (!file || !(file instanceof File)) {
    return NextResponse.json(
      { error: "A PDF file is required." },
      { status: 400 },
    );
  }

  if (
    file.type !== "application/pdf" &&
    !file.name.toLowerCase().endsWith(".pdf")
  ) {
    return NextResponse.json(
      { error: "Only PDF files are supported." },
      { status: 400 },
    );
  }

  if (file.size > MAX_FILE_SIZE) {
    return NextResponse.json(
      { error: "PDF file exceeds the 50 MB size limit." },
      { status: 400 },
    );
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await processAndSaveBook(buffer);

    return NextResponse.json({
      outputFile: result.outputFile,
      book: result.book,
      downloadUrl: `/api/book/download?file=${encodeURIComponent(result.outputFile)}`,
    });
  } catch (error) {
    console.error("Book process error:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to process book PDF.",
      },
      { status: 500 },
    );
  }
}
