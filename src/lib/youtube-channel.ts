const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";

const MAX_SHORT_DURATION_SECONDS = 60;
const REGULAR_VIDEO_CONTENT_TYPE = "LOCKUP_CONTENT_TYPE_VIDEO";

const CHANNEL_URL_PATTERNS = [
  /(?:https?:\/\/)?(?:www\.)?youtube\.com\/@([a-zA-Z0-9._-]+)/,
  /(?:https?:\/\/)?(?:www\.)?youtube\.com\/channel\/([a-zA-Z0-9_-]+)/,
  /(?:https?:\/\/)?(?:www\.)?youtube\.com\/c\/([a-zA-Z0-9._-]+)/,
  /(?:https?:\/\/)?(?:www\.)?youtube\.com\/user\/([a-zA-Z0-9._-]+)/,
];

export interface ChannelVideo {
  videoId: string;
  title: string;
}

export function isValidYouTubeChannelInput(input: string): boolean {
  return buildChannelVideosUrl(input) !== null;
}

export function buildChannelVideosUrl(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  for (const pattern of CHANNEL_URL_PATTERNS) {
    const match = trimmed.match(pattern);
    if (!match) continue;

    if (pattern.source.includes("@")) {
      return `https://www.youtube.com/@${match[1]}/videos`;
    }
    if (pattern.source.includes("channel")) {
      return `https://www.youtube.com/channel/${match[1]}/videos`;
    }
    if (pattern.source.includes("\\/c\\/")) {
      return `https://www.youtube.com/c/${match[1]}/videos`;
    }
    return `https://www.youtube.com/user/${match[1]}/videos`;
  }

  return null;
}

function extractJsonAssignment(html: string, variableName: string): unknown | null {
  const marker = `${variableName} = `;
  const start = html.indexOf(marker);
  if (start === -1) return null;

  const jsonStart = start + marker.length;
  if (html[jsonStart] !== "{") return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = jsonStart; index < html.length; index++) {
    const char = html[index];

    if (inString) {
      if (escaped) {
        escaped = false;
        continue;
      }
      if (char === "\\") {
        escaped = true;
        continue;
      }
      if (char === '"') inString = false;
      continue;
    }

    if (char === '"') {
      inString = true;
      continue;
    }

    if (char === "{") depth++;
    if (char === "}") {
      depth--;
      if (depth === 0) {
        return JSON.parse(html.slice(jsonStart, index + 1));
      }
    }
  }

  return null;
}

function extractInnertubeApiKey(html: string): string {
  const match = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/);
  return match?.[1] ?? "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8";
}

function extractInnertubeContext(html: string): Record<string, unknown> {
  const clientVersionMatch = html.match(/"INNERTUBE_CONTEXT_CLIENT_VERSION":"([^"]+)"/);
  const clientNameMatch = html.match(/"INNERTUBE_CONTEXT_CLIENT_NAME":(\d+)/);

  return {
    client: {
      hl: "en",
      gl: "US",
      clientName: clientNameMatch ? Number(clientNameMatch[1]) : "WEB",
      clientVersion: clientVersionMatch?.[1] ?? "2.20250328.01.00",
    },
  };
}

function getNodeText(node: unknown): string | null {
  if (!node || typeof node !== "object") return null;

  const value = node as Record<string, unknown>;

  if (typeof value.content === "string") return value.content;
  if (typeof value.simpleText === "string") return value.simpleText;

  if (Array.isArray(value.runs)) {
    return value.runs
      .map((run) => {
        if (run && typeof run === "object" && "text" in run) {
          return String((run as { text?: string }).text ?? "");
        }
        return "";
      })
      .join("");
  }

  return null;
}

export function parseDurationLabel(label: string | null | undefined): number | null {
  if (!label) return null;

  const parts = label
    .trim()
    .split(":")
    .map((part) => Number(part));

  if (parts.some((part) => Number.isNaN(part))) return null;

  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }

  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }

  return null;
}

function getLockupDurationSeconds(
  lockupRecord: Record<string, unknown>,
): number | null {
  const contentImage = lockupRecord.contentImage as
    | Record<string, unknown>
    | undefined;
  const thumbnailViewModel = contentImage?.thumbnailViewModel as
    | Record<string, unknown>
    | undefined;
  const overlays = thumbnailViewModel?.overlays;

  if (!Array.isArray(overlays)) return null;

  for (const overlay of overlays) {
    if (!overlay || typeof overlay !== "object") continue;

    const badges = (
      overlay as {
        thumbnailBottomOverlayViewModel?: {
          badges?: Array<{
            thumbnailBadgeViewModel?: { text?: string };
          }>;
        };
      }
    ).thumbnailBottomOverlayViewModel?.badges;

    if (!Array.isArray(badges)) continue;

    for (const badge of badges) {
      const duration = parseDurationLabel(
        badge?.thumbnailBadgeViewModel?.text,
      );
      if (duration !== null) return duration;
    }
  }

  return null;
}

function getRendererDurationSeconds(
  renderer: Record<string, unknown>,
): number | null {
  const overlays = (
    renderer.thumbnailOverlays as Array<Record<string, unknown>> | undefined
  )?.find((overlay) => overlay.thumbnailOverlayTimeStatusRenderer);

  const timeStatus = overlays?.thumbnailOverlayTimeStatusRenderer as
    | Record<string, unknown>
    | undefined;

  return parseDurationLabel(getNodeText(timeStatus?.text));
}

function isRegularVideoDuration(durationSeconds: number | null): boolean {
  if (durationSeconds === null) return true;
  return durationSeconds > MAX_SHORT_DURATION_SECONDS;
}

function extractVideosTabContent(data: unknown): unknown | null {
  if (!data || typeof data !== "object") return null;

  const tabs = (data as Record<string, unknown>).contents as
    | Record<string, unknown>
    | undefined;
  const browseRenderer = tabs?.twoColumnBrowseResultsRenderer as
    | Record<string, unknown>
    | undefined;
  const tabItems = browseRenderer?.tabs;

  if (!Array.isArray(tabItems)) return null;

  for (const tab of tabItems) {
    if (!tab || typeof tab !== "object") continue;

    const tabRenderer = (tab as Record<string, unknown>).tabRenderer as
      | Record<string, unknown>
      | undefined;

    if (tabRenderer?.title === "Videos") {
      return tabRenderer.content ?? null;
    }
  }

  return null;
}

function addRegularVideo(
  videos: Map<string, ChannelVideo>,
  videoId: string | null | undefined,
  title: string | null | undefined,
  durationSeconds: number | null,
): void {
  if (!videoId || !title || !isRegularVideoDuration(durationSeconds)) return;
  videos.set(videoId, { videoId, title });
}

function collectRegularVideosFromItems(
  node: unknown,
  videos: Map<string, ChannelVideo>,
): void {
  if (!node || typeof node !== "object") return;

  if (Array.isArray(node)) {
    node.forEach((item) => collectRegularVideosFromItems(item, videos));
    return;
  }

  const record = node as Record<string, unknown>;

  if (record.shortsLockupViewModel || record.reelItemRenderer) {
    return;
  }

  if (record.richItemRenderer && typeof record.richItemRenderer === "object") {
    const renderer = record.richItemRenderer as Record<string, unknown>;
    const content = renderer.content;

    if (content && typeof content === "object") {
      const lockup = (content as Record<string, unknown>).lockupViewModel;

      if (lockup && typeof lockup === "object") {
        const lockupRecord = lockup as Record<string, unknown>;

        if (lockupRecord.contentType === REGULAR_VIDEO_CONTENT_TYPE) {
          const metadata = lockupRecord.metadata as
            | Record<string, unknown>
            | undefined;
          const lockupMetadata = metadata?.lockupMetadataViewModel as
            | Record<string, unknown>
            | undefined;

          addRegularVideo(
            videos,
            typeof lockupRecord.contentId === "string"
              ? lockupRecord.contentId
              : null,
            getNodeText(lockupMetadata?.title),
            getLockupDurationSeconds(lockupRecord),
          );
        }
      }
    }

    return;
  }

  if (record.videoRenderer && typeof record.videoRenderer === "object") {
    const renderer = record.videoRenderer as Record<string, unknown>;
    addRegularVideo(
      videos,
      typeof renderer.videoId === "string" ? renderer.videoId : null,
      getNodeText(renderer.title),
      getRendererDurationSeconds(renderer),
    );
    return;
  }

  if (
    record.gridVideoRenderer &&
    typeof record.gridVideoRenderer === "object"
  ) {
    const renderer = record.gridVideoRenderer as Record<string, unknown>;
    addRegularVideo(
      videos,
      typeof renderer.videoId === "string" ? renderer.videoId : null,
      getNodeText(renderer.title),
      getRendererDurationSeconds(renderer),
    );
    return;
  }

  Object.values(record).forEach((value) =>
    collectRegularVideosFromItems(value, videos),
  );
}

async function fetchChannelPage(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: {
      "User-Agent": USER_AGENT,
      "Accept-Language": "en-US,en;q=0.9",
    },
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("Unable to load the YouTube channel page.");
  }

  return response.text();
}

async function fetchContinuationPage(
  continuation: string,
  apiKey: string,
  context: Record<string, unknown>,
): Promise<unknown> {
  const response = await fetch(
    `https://www.youtube.com/youtubei/v1/browse?key=${apiKey}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": USER_AGENT,
      },
      body: JSON.stringify({
        context,
        continuation,
      }),
      cache: "no-store",
    },
  );

  if (!response.ok) {
    throw new Error("Unable to load more channel videos.");
  }

  return response.json();
}

function findNextContinuationToken(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;

  if (Array.isArray(data)) {
    for (const item of data) {
      const token = findNextContinuationToken(item);
      if (token) return token;
    }
    return null;
  }

  const record = data as Record<string, unknown>;

  if (
    record.continuationItemRenderer &&
    typeof record.continuationItemRenderer === "object"
  ) {
    const continuationRenderer = record.continuationItemRenderer as Record<
      string,
      unknown
    >;
    const endpoint = continuationRenderer.continuationEndpoint;

    if (endpoint && typeof endpoint === "object") {
      const command = (endpoint as Record<string, unknown>).continuationCommand;

      if (command && typeof command === "object") {
        const token = (command as { token?: string }).token;
        if (token) return token;
      }
    }
  }

  for (const value of Object.values(record)) {
    const token = findNextContinuationToken(value);
    if (token) return token;
  }

  return null;
}

export async function fetchChannelVideos(channelUrl: string): Promise<ChannelVideo[]> {
  const videosUrl = buildChannelVideosUrl(channelUrl);
  if (!videosUrl) {
    throw new Error("Invalid YouTube channel URL.");
  }

  const html = await fetchChannelPage(videosUrl);
  const initialData = extractJsonAssignment(html, "var ytInitialData");

  if (!initialData) {
    throw new Error("Could not read channel data from YouTube.");
  }

  const videosTabContent = extractVideosTabContent(initialData);
  if (!videosTabContent) {
    throw new Error("Could not find the Videos tab for this channel.");
  }

  const videos = new Map<string, ChannelVideo>();
  collectRegularVideosFromItems(videosTabContent, videos);

  const apiKey = extractInnertubeApiKey(html);
  const context = extractInnertubeContext(html);
  let continuationToken = findNextContinuationToken(videosTabContent);
  const seenTokens = new Set<string>();

  while (continuationToken && !seenTokens.has(continuationToken)) {
    seenTokens.add(continuationToken);

    const continuationData = await fetchContinuationPage(
      continuationToken,
      apiKey,
      context,
    );
    collectRegularVideosFromItems(continuationData, videos);
    continuationToken = findNextContinuationToken(continuationData);
  }

  return Array.from(videos.values());
}

export function isShortFormVideoDuration(durationSeconds: number): boolean {
  return durationSeconds <= MAX_SHORT_DURATION_SECONDS;
}
