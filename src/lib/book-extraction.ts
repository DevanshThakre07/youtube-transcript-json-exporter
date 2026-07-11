import fs from "fs/promises";
import path from "path";
import OpenAI from "openai";
import { extractText, getDocumentProxy } from "unpdf";

export interface BookSection {
  section_id: string;
  text: string;
  page_start: number;
  page_end: number;
  quotes: string[];
}

export interface BookChapter {
  chapter_id: string;
  chapter_title: string;
  summary: string;
  sections: BookSection[];
}

export interface BookExport {
  document_id: string;
  title: string;
  author: string;
  chapters: BookChapter[];
}

export interface BookProcessResult {
  outputFile: string;
  book: BookExport;
}

interface PageContent {
  page: number;
  text: string;
}

interface ChapterOutline {
  chapter_title: string;
  page_start: number;
  page_end: number;
}

interface BookOutline {
  title: string;
  author: string;
  chapters: ChapterOutline[];
}

const OUTPUT_DIR = path.join(process.cwd(), "book-output");
const MAX_CHARS_PER_LLM_CALL = 28_000;

const OUTLINE_SCHEMA = `{
  "title": "Book title",
  "author": "Author name",
  "chapters": [
    {
      "chapter_title": "Chapter title",
      "page_start": 1,
      "page_end": 15
    }
  ]
}`;

const CHAPTER_SCHEMA = `{
  "summary": "Short chapter summary (2-4 sentences)",
  "sections": [
    {
      "text": "Chunk of chapter text preserving key ideas",
      "page_start": 12,
      "page_end": 13,
      "quotes": ["Notable short quote from this section, if any"]
    }
  ]
}`;

function getOpenAIClient(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    throw new Error(
      "OPENAI_API_KEY is missing. Add it to .env.local to process books.",
    );
  }

  return new OpenAI({ apiKey });
}

export function getBookOutputDir(): string {
  return OUTPUT_DIR;
}

export function sanitizeOutputFilename(title: string): string {
  return (
    title
      .replace(/[/\\:*?"<>|]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 200) || "book-export"
  );
}

function generateDocumentId(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 40);

  return `book_${slug || "001"}`;
}

function padId(num: number, width = 2): string {
  return String(num).padStart(width, "0");
}

export async function ensureBookOutputDir(): Promise<void> {
  await fs.mkdir(OUTPUT_DIR, { recursive: true });
}

export async function extractPdfPages(buffer: Buffer): Promise<PageContent[]> {
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const { totalPages, text } = await extractText(pdf, { mergePages: false });

  const pages: PageContent[] = [];

  for (let i = 0; i < totalPages; i++) {
    const pageText = (text[i] ?? "").trim();
    if (pageText) {
      pages.push({ page: i + 1, text: pageText });
    }
  }

  if (pages.length === 0) {
    throw new Error("No readable text found in the PDF.");
  }

  return pages;
}

function formatPagesForPrompt(pages: PageContent[]): string {
  return pages
    .map((p) => `[Page ${p.page}]\n${p.text}`)
    .join("\n\n");
}

function getPagesInRange(
  pages: PageContent[],
  start: number,
  end: number,
): PageContent[] {
  return pages.filter((p) => p.page >= start && p.page <= end);
}

function splitPagesIntoChunks(
  pages: PageContent[],
  maxChars: number,
): PageContent[][] {
  const chunks: PageContent[][] = [];
  let current: PageContent[] = [];
  let currentLength = 0;

  for (const page of pages) {
    const pageLength = page.text.length + 20;

    if (current.length > 0 && currentLength + pageLength > maxChars) {
      chunks.push(current);
      current = [page];
      currentLength = pageLength;
    } else {
      current.push(page);
      currentLength += pageLength;
    }
  }

  if (current.length > 0) {
    chunks.push(current);
  }

  return chunks;
}

async function callOpenAIJson(
  systemPrompt: string,
  userPrompt: string,
): Promise<string> {
  const client = getOpenAIClient();

  const response = await client.chat.completions.create({
    model: process.env.OPENAI_MODEL || "gpt-4o-mini",
    temperature: 0.1,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
  });

  const content = response.choices[0]?.message?.content;

  if (!content) {
    throw new Error("OpenAI returned an empty response.");
  }

  return content;
}

function parseOutline(content: string, totalPages: number): BookOutline {
  const parsed = JSON.parse(content) as Partial<BookOutline>;

  const title = parsed.title?.trim() || "Unknown Title";
  const author = parsed.author?.trim() || "Unknown Author";

  let chapters: ChapterOutline[] = [];

  if (Array.isArray(parsed.chapters) && parsed.chapters.length > 0) {
    chapters = parsed.chapters
      .map((ch) => ({
        chapter_title: ch.chapter_title?.trim() || "Untitled Chapter",
        page_start: Math.max(1, Number(ch.page_start) || 1),
        page_end: Math.min(totalPages, Number(ch.page_end) || totalPages),
      }))
      .filter((ch) => ch.page_start <= ch.page_end);
  }

  if (chapters.length === 0) {
    chapters = [
      {
        chapter_title: "Full Book",
        page_start: 1,
        page_end: totalPages,
      },
    ];
  }

  return { title, author, chapters };
}

function parseChapterSections(
  content: string,
  chapterIndex: number,
  sectionOffset: number,
): { summary: string; sections: BookSection[] } {
  const parsed = JSON.parse(content) as {
    summary?: string;
    sections?: Array<{
      text?: string;
      page_start?: number;
      page_end?: number;
      quotes?: string[];
    }>;
  };

  const summary =
    parsed.summary?.trim() || "Summary not available for this chapter.";

  const sections: BookSection[] = Array.isArray(parsed.sections)
    ? parsed.sections
        .map((sec, idx) => ({
          section_id: `ch_${padId(chapterIndex)}_sec_${padId(sectionOffset + idx + 1)}`,
          text: sec.text?.trim() || "",
          page_start: Math.max(1, Number(sec.page_start) || 1),
          page_end: Math.max(1, Number(sec.page_end) || 1),
          quotes: Array.isArray(sec.quotes)
            ? sec.quotes.map((q) => String(q).trim()).filter(Boolean)
            : [],
        }))
        .filter((sec) => sec.text.length > 0)
    : [];

  return { summary, sections };
}

async function detectBookOutline(
  pages: PageContent[],
): Promise<BookOutline> {
  const totalPages = pages[pages.length - 1]?.page ?? pages.length;
  const previewPages = pages.slice(0, Math.min(30, pages.length));
  const previewText = formatPagesForPrompt(previewPages);

  const content = await callOpenAIJson(
    `You analyze book PDFs and identify their structure.
Return only valid JSON matching the requested schema.
Use the table of contents, chapter headings, and page markers to identify chapters.
If no clear chapters exist, return a single chapter spanning the full book.
page_start and page_end must be within 1 and ${totalPages}.`,
    `Identify the book title, author, and chapter structure from these pages.
The book has ${totalPages} total pages.

Return JSON with exactly this shape:
${OUTLINE_SCHEMA}

Pages:
${previewText}`,
  );

  return parseOutline(content, totalPages);
}

const SECTIONS_ONLY_SCHEMA = `{
  "sections": [
    {
      "text": "Chunk of chapter text preserving key ideas",
      "page_start": 12,
      "page_end": 13,
      "quotes": ["Notable short quote from this section, if any"]
    }
  ]
}`;

async function processChapter(
  chapterPages: PageContent[],
  chapterIndex: number,
  chapterTitle: string,
): Promise<BookChapter> {
  const chapterId = `ch_${padId(chapterIndex)}`;
  const pageChunks = splitPagesIntoChunks(
    chapterPages,
    MAX_CHARS_PER_LLM_CALL,
  );

  let summary = "";
  const allSections: BookSection[] = [];
  let sectionOffset = 0;

  for (const [chunkIndex, chunk] of pageChunks.entries()) {
    const chunkText = formatPagesForPrompt(chunk);
    const isFirstChunk = chunkIndex === 0;

    const content = await callOpenAIJson(
      `You structure book content into readable sections for a JSON export.
Return only valid JSON matching the requested schema.
- Create 2-6 sections per chunk, each with meaningful text chunks (not single sentences).
- page_start and page_end must reflect the actual page numbers from the [Page N] markers.
- quotes should only include short, notable quotes (0-2 per section). Use empty array if none.
- summary should capture the chapter's main ideas (only when requested).`,
      `Structure this chapter into sections.

Chapter: "${chapterTitle}" (${chapterId})
${isFirstChunk ? "Also provide a short chapter summary." : "Return sections only — no summary."}

Return JSON with exactly this shape:
${isFirstChunk ? CHAPTER_SCHEMA : SECTIONS_ONLY_SCHEMA}

Chapter text:
${chunkText}`,
    );

    const parsed = parseChapterSections(content, chapterIndex, sectionOffset);

    if (isFirstChunk && parsed.summary) {
      summary = parsed.summary;
    }

    allSections.push(...parsed.sections);
    sectionOffset += parsed.sections.length;
  }

  if (!summary) {
    summary = `Overview of ${chapterTitle}.`;
  }

  return {
    chapter_id: chapterId,
    chapter_title: chapterTitle,
    summary,
    sections: allSections,
  };
}

export async function processBookPdf(buffer: Buffer): Promise<BookExport> {
  const pages = await extractPdfPages(buffer);
  const outline = await detectBookOutline(pages);

  const chapters: BookChapter[] = [];

  for (const [index, chapterOutline] of outline.chapters.entries()) {
    const chapterPages = getPagesInRange(
      pages,
      chapterOutline.page_start,
      chapterOutline.page_end,
    );

    if (chapterPages.length === 0) continue;

    const chapter = await processChapter(
      chapterPages,
      index + 1,
      chapterOutline.chapter_title,
    );
    chapters.push(chapter);
  }

  if (chapters.length === 0) {
    throw new Error("Could not extract any chapters from the PDF.");
  }

  return {
    document_id: generateDocumentId(outline.title),
    title: outline.title,
    author: outline.author,
    chapters,
  };
}

export async function saveBookExport(book: BookExport): Promise<string> {
  await ensureBookOutputDir();

  const outputFile = `${sanitizeOutputFilename(book.title)}.json`;
  const outputPath = path.join(OUTPUT_DIR, outputFile);

  await fs.writeFile(outputPath, JSON.stringify(book, null, 2), "utf-8");

  return outputFile;
}

export async function processAndSaveBook(
  buffer: Buffer,
): Promise<BookProcessResult> {
  const book = await processBookPdf(buffer);
  const outputFile = await saveBookExport(book);

  return { outputFile, book };
}
