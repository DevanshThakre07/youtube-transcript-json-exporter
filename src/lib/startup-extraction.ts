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
  "problem": "The specific real-world problem or pain point in the market that the founder identified and decided to solve with their product. Focus on the gap, frustration, or unmet need they noticed — not personal life challenges.",
  "solution": "The actual product or service the founder built to solve that problem. Describe what it does and how it directly addresses the problem.",
  "distribution": "The specific channels, tactics, and strategies the founder used to acquire their first users and grow the product — e.g. cold outreach, Reddit, SEO, TikTok, influencer marketing, App Store, word of mouth.",
  "team": {
    "size": "Number of people on the founding team or company at the time of the story (e.g. solo founder, 2-person team, 5 employees).",
    "roles": "What types of people are on the team — e.g. developer, designer, marketer, co-founder. Include the founder's own role."
  },
  "tools": ["Only list tools, frameworks, and technologies used to BUILD the product — e.g. React, Supabase, Python, Figma, AWS, Stripe, Claude Code. Do NOT include social media platforms, marketing tools, laptops, or content platforms."],
  "icp": "The specific target audience or ideal customer the product is built for — be specific about who they are, e.g. 'event hosts planning weddings and birthday parties' not just 'people'.",
  "revenue": "Any specific revenue numbers mentioned — MRR, ARR, monthly revenue, total revenue, or growth milestones."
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

function parseExtraction(
  content: string,
  sourceTitle: string,
): StartupExtraction {
  const parsed = JSON.parse(content) as Partial<StartupExtraction>;

  return {
    title: sourceTitle,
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
    temperature: 0.1,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content: `You are an expert at extracting structured startup insights from YouTube interview transcripts.

Context: These transcripts are from the Starter Story YouTube channel, where founders tell their startup stories in interviews. Each video features ONE founder or founding team talking about their specific product/business.

Rules:
- Extract only what is explicitly stated in the transcript. Do not infer or guess.
- Be specific and concrete — avoid vague generalisations.
- For "problem": identify the real market gap or pain point the founder noticed before building their product, not personal challenges.
- For "solution": describe the actual product they built and how it directly solves that problem.
- For "tools": list ONLY the software tools, frameworks, databases, and development platforms used to BUILD the product. Exclude social media, marketing channels, hardware, and content platforms.
- If a field is not mentioned in the transcript, return "Not mentioned in transcript".
- Return only valid JSON matching the requested schema.`,
      },
      {
        role: "user",
        content: `Extract startup insights from this founder interview transcript.

Return JSON with exactly this shape (do not include a "title" field):
${EXTRACTION_SCHEMA}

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

  // Always name the output file after the source transcript title (not AI-derived).
  const outputFile = `${sanitizeOutputFilename(transcript.title)}.json`;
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
