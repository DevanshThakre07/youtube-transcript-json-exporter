import fs from "fs/promises";
import path from "path";
import OpenAI from "openai";
import type { TranscriptExport } from "@/lib/youtube";

export interface StartupExtraction {
  title: string;
  problem: string;
  solution: string;
  distribution: string;
  team: {
    size: string;
    roles: string;
  };
  tools: string[];
  icp: string;
  revenue: string;
}

export interface ExtractionProcessResult {
  sourceFile: string;
  outputFile: string;
  extraction: StartupExtraction;
}

const SOURCE_DIR = path.join(
  process.cwd(),
  "all-transcripts",
  "Starter-Storys",
);
const OUTPUT_DIR = path.join(process.cwd(), "specific-info");

const EXTRACTION_SCHEMA = `{
  "title": "Startup or product name from the story",
  "problem": "The core problem or pain point the founders identified",
  "solution": "What they built and how it solves the problem",
  "distribution": "How they acquired users, marketed, and grew distribution",
  "team": {
    "size": "Team size (e.g. 2 people, solo founder, 5-person team)",
    "roles": "Types of people on the team (e.g. developer, designer, co-founder)"
  },
  "tools": ["List of tools, platforms, and technologies they used"],
  "icp": "Ideal customer profile / target audience",
  "revenue": "Revenue figures, MRR, ARR, or financial milestones mentioned"
}`;

function getOpenAIClient(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    throw new Error(
      "OPENAI_API_KEY is missing. Add it to .env.local to run extraction.",
    );
  }

  return new OpenAI({ apiKey });
}

export function getSourceDir(): string {
  return SOURCE_DIR;
}

export function getOutputDir(): string {
  return OUTPUT_DIR;
}

export function sanitizeOutputFilename(title: string): string {
  return (
    title
      .replace(/[/\\:*?"<>|]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 200) || "startup-extraction"
  );
}

export async function ensureOutputDir(): Promise<void> {
  await fs.mkdir(OUTPUT_DIR, { recursive: true });
}

export async function listSourceTranscriptFiles(): Promise<string[]> {
  const entries = await fs.readdir(SOURCE_DIR);
  return entries.filter((entry) => entry.endsWith(".json")).sort();
}

export async function listExtractedFiles(): Promise<string[]> {
  await ensureOutputDir();
  const entries = await fs.readdir(OUTPUT_DIR);
  return entries.filter((entry) => entry.endsWith(".json")).sort();
}

function transcriptToText(transcript: TranscriptExport): string {
  return transcript.content.map((item) => item.text).join("\n\n");
}

function parseExtraction(content: string, fallbackTitle: string): StartupExtraction {
  const parsed = JSON.parse(content) as Partial<StartupExtraction>;

  return {
    title: parsed.title?.trim() || fallbackTitle,
    problem: parsed.problem?.trim() || "Not mentioned in transcript",
    solution: parsed.solution?.trim() || "Not mentioned in transcript",
    distribution: parsed.distribution?.trim() || "Not mentioned in transcript",
    team: {
      size: parsed.team?.size?.trim() || "Not mentioned in transcript",
      roles: parsed.team?.roles?.trim() || "Not mentioned in transcript",
    },
    tools: Array.isArray(parsed.tools)
      ? parsed.tools.map((tool) => String(tool).trim()).filter(Boolean)
      : [],
    icp: parsed.icp?.trim() || "Not mentioned in transcript",
    revenue: parsed.revenue?.trim() || "Not mentioned in transcript",
  };
}

export async function extractStartupInsights(
  transcript: TranscriptExport,
): Promise<StartupExtraction> {
  const client = getOpenAIClient();
  const transcriptText = transcriptToText(transcript);

  const response = await client.chat.completions.create({
    model: process.env.OPENAI_MODEL || "gpt-4o-mini",
    temperature: 0.2,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content:
          "You extract structured startup insights from interview transcripts. Return only valid JSON matching the requested schema. Be specific and concise. Use direct evidence from the transcript. If something is not mentioned, say 'Not mentioned in transcript'.",
      },
      {
        role: "user",
        content: `Extract startup insights from this transcript.

Return JSON with exactly this shape:
${EXTRACTION_SCHEMA}

Transcript title: ${transcript.title}

Transcript:
${transcriptText}`,
      },
    ],
  });

  const messageContent = response.choices[0]?.message?.content;

  if (!messageContent) {
    throw new Error("OpenAI returned an empty extraction response.");
  }

  return parseExtraction(messageContent, transcript.title);
}

export async function processTranscriptFile(
  filename: string,
): Promise<ExtractionProcessResult> {
  const sourcePath = path.join(SOURCE_DIR, filename);
  const raw = await fs.readFile(sourcePath, "utf-8");
  const transcript = JSON.parse(raw) as TranscriptExport;
  const extraction = await extractStartupInsights(transcript);

  await ensureOutputDir();

  const outputFile = `${sanitizeOutputFilename(extraction.title)}.json`;
  const outputPath = path.join(OUTPUT_DIR, outputFile);

  await fs.writeFile(outputPath, JSON.stringify(extraction, null, 2), "utf-8");

  return {
    sourceFile: filename,
    outputFile,
    extraction,
  };
}

export async function processTranscriptFiles(
  limit?: number,
): Promise<ExtractionProcessResult[]> {
  const files = await listSourceTranscriptFiles();
  const selectedFiles = typeof limit === "number" ? files.slice(0, limit) : files;
  const results: ExtractionProcessResult[] = [];

  for (const file of selectedFiles) {
    results.push(await processTranscriptFile(file));
  }

  return results;
}

export async function readExtractionFile(
  filename: string,
): Promise<StartupExtraction> {
  const outputPath = path.join(OUTPUT_DIR, filename);
  const raw = await fs.readFile(outputPath, "utf-8");
  return JSON.parse(raw) as StartupExtraction;
}
