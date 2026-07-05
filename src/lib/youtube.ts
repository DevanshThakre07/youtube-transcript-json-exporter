import type { TranscriptSegment } from "youtube-transcript-plus";

const YOUTUBE_URL_PATTERNS = [
  /(?:https?:\/\/)?(?:www\.)?youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})/,
  /(?:https?:\/\/)?(?:www\.)?youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
  /(?:https?:\/\/)?(?:www\.)?youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
  /(?:https?:\/\/)?(?:www\.)?youtube\.com\/live\/([a-zA-Z0-9_-]{11})/,
  /(?:https?:\/\/)?youtu\.be\/([a-zA-Z0-9_-]{11})/,
  /^([a-zA-Z0-9_-]{11})$/,
];

export function extractVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  for (const pattern of YOUTUBE_URL_PATTERNS) {
    const match = trimmed.match(pattern);
    if (match?.[1]) return match[1];
  }

  return null;
}

export function isValidYouTubeInput(input: string): boolean {
  return extractVideoId(input) !== null;
}

export function getLanguageName(code: string): string {
  try {
    const baseCode = code.split("-")[0];
    const displayNames = new Intl.DisplayNames(["en"], { type: "language" });
    const name = displayNames.of(baseCode);
    if (name && name.toLowerCase() !== baseCode.toLowerCase()) {
      return name;
    }
  } catch {
    // Fall through to the raw code below.
  }

  return code;
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, code) =>
      String.fromCharCode(parseInt(code, 16)),
    )
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

const BRACKET_NOISE_PATTERN =
  /\[(?:music|applause|laughter|cheering|silence|inaudible|speaking foreign language|foreign language|crowd cheering|audience cheering)\]/gi;

function isNoiseParenthetical(inner: string): boolean {
  const normalized = inner.trim();
  if (!normalized) return true;

  const noisePatterns = [
    /^(?:ha+|ba+|la+|woo+|ah+|oh+|mm+|u+h+|h+m+)(?:\s*[!?.]*)*$/i,
    /^(?:music|applause|laughter|cheering|silence|inaudible)$/i,
    /^[^a-zA-Z0-9]*$/,
  ];

  if (noisePatterns.some((pattern) => pattern.test(normalized))) return true;
  if (/(.)\1{4,}/.test(normalized)) return true;

  const letters = normalized.replace(/[^a-zA-Z]/g, "").length;
  return letters === 0;
}

export function cleanTranscriptText(text: string): string {
  let cleaned = decodeHtmlEntities(text).replace(/\s+/g, " ").trim();
  if (!cleaned) return "";

  cleaned = cleaned.replace(BRACKET_NOISE_PATTERN, " ");
  cleaned = cleaned.replace(/♪[^♪]*♪/g, " ");
  cleaned = cleaned.replace(/♪/g, " ");
  cleaned = cleaned.replace(/\(\s*[^)]+\s*\)/g, (match) =>
    isNoiseParenthetical(match.slice(1, -1)) ? " " : match,
  );
  cleaned = cleaned.replace(/\*\s*[^*]+\s*\*/g, (match) => {
    const inner = match.slice(1, -1).trim();
    return /^(?:music|applause|laughter|cheering|silence|inaudible)$/i.test(
      inner,
    )
      ? " "
      : match;
  });
  cleaned = cleaned.replace(/(?:^|\s)>{1,2}\s*/g, " ");
  cleaned = cleaned.replace(/\b(?:um+|uh+|erm+|hmm+)\b/gi, " ");
  cleaned = cleaned.replace(/\.{3,}/g, "...");
  cleaned = cleaned.replace(/([!?])\1+/g, "$1");
  cleaned = cleaned.replace(/\s+([,.!?;:])/g, "$1");
  cleaned = cleaned.replace(/\s+/g, " ").trim();

  return cleaned;
}

export function getDownloadFilename(title: string): string {
  const sanitized = sanitizeFilename(title);
  return `${sanitized}.json`;
}

export function sanitizeFilename(title: string): string {
  return (
    title
      .replace(/[/\\:*?"<>|]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 200) || "youtube-transcript"
  );
}

export function getUniqueDownloadFilename(
  title: string,
  usedNames: Set<string>,
): string {
  const base = sanitizeFilename(title);
  let filename = `${base}.json`;
  let suffix = 1;

  while (usedNames.has(filename.toLowerCase())) {
    filename = `${base}_${suffix}.json`;
    suffix++;
  }

  usedNames.add(filename.toLowerCase());
  return filename;
}

export function groupIntoParagraphs(segments: TranscriptSegment[]): string[] {
  const paragraphs: string[] = [];
  let current = "";
  let lastEnd = 0;

  const PAUSE_THRESHOLD = 2.5;
  const MIN_CHARS = 220;
  const MAX_CHARS = 650;

  for (const segment of segments) {
    const text = cleanTranscriptText(segment.text);
    if (!text) continue;

    const gap = segment.offset - lastEnd;
    const endsSentence = /[.!?]["']?\s*$/.test(current);
    const shouldBreak =
      current.length > 0 &&
      (gap > PAUSE_THRESHOLD ||
        (current.length >= MIN_CHARS && endsSentence) ||
        current.length >= MAX_CHARS);

    if (shouldBreak) {
      const paragraph = cleanTranscriptText(current.trim());
      if (paragraph) paragraphs.push(paragraph);
      current = text;
    } else {
      current = current ? `${current} ${text}` : text;
    }

    lastEnd = segment.offset + segment.duration;
  }

  if (current.trim()) {
    paragraphs.push(cleanTranscriptText(current.trim()));
  }

  return paragraphs.filter(Boolean);
}

export interface TranscriptExport {
  title: string;
  language: string;
  content: Array<{ paragraph: number; text: string }>;
}

export function buildExportPayload(
  title: string,
  languageCode: string,
  segments: TranscriptSegment[],
): TranscriptExport {
  const paragraphs = groupIntoParagraphs(segments);

  return {
    title,
    language: getLanguageName(languageCode),
    content: paragraphs.map((text, index) => ({
      paragraph: index + 1,
      text,
    })),
  };
}
