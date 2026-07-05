import { NextResponse } from "next/server";
import {
  fetchTranscript,
  YoutubeTranscriptDisabledError,
  YoutubeTranscriptInvalidVideoIdError,
  YoutubeTranscriptNotAvailableError,
  YoutubeTranscriptNotAvailableLanguageError,
  YoutubeTranscriptTooManyRequestError,
  YoutubeTranscriptVideoUnavailableError,
} from "youtube-transcript-plus";
import {
  buildExportPayload,
  extractVideoId,
  isValidYouTubeInput,
} from "@/lib/youtube";
import { isShortFormVideoDuration } from "@/lib/youtube-channel";

export async function POST(request: Request) {
  let body: { url?: string; channelMode?: boolean };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body. Expected JSON with a url field." },
      { status: 400 },
    );
  }

  const url = body.url?.trim();
  const channelMode = body.channelMode === true;

  if (!url) {
    return NextResponse.json(
      { error: "Please enter a YouTube video URL." },
      { status: 400 },
    );
  }

  if (!isValidYouTubeInput(url)) {
    return NextResponse.json(
      {
        error:
          "That doesn't look like a valid YouTube URL. Try a link like https://www.youtube.com/watch?v=VIDEO_ID",
      },
      { status: 400 },
    );
  }

  const videoId = extractVideoId(url)!;

  try {
    const result = await fetchTranscript(videoId, {
      videoDetails: true,
      retries: 2,
      retryDelay: 1000,
    });

    const durationSeconds = Number(result.videoDetails.lengthSeconds);
    if (
      channelMode &&
      Number.isFinite(durationSeconds) &&
      isShortFormVideoDuration(durationSeconds)
    ) {
      return NextResponse.json({ skipped: true, reason: "short" }, { status: 404 });
    }

    const segments = result.segments;
    const languageCode = segments[0]?.lang ?? "en";
    const payload = buildExportPayload(
      result.videoDetails.title,
      languageCode,
      segments,
    );

    return NextResponse.json(payload);
  } catch (error) {
    if (error instanceof YoutubeTranscriptInvalidVideoIdError) {
      return NextResponse.json(
        { error: "Invalid YouTube video ID. Check the URL and try again." },
        { status: 400 },
      );
    }

    if (error instanceof YoutubeTranscriptVideoUnavailableError) {
      return NextResponse.json(
        {
          error:
            "This video is unavailable. It may have been removed or set to private.",
        },
        { status: 404 },
      );
    }

    if (error instanceof YoutubeTranscriptDisabledError) {
      return NextResponse.json(
        {
          error:
            "Captions are disabled for this video, so no transcript is available.",
        },
        { status: 404 },
      );
    }

    if (error instanceof YoutubeTranscriptNotAvailableError) {
      return NextResponse.json(
        {
          error:
            "No transcript is available for this video. Try another video with captions enabled.",
        },
        { status: 404 },
      );
    }

    if (error instanceof YoutubeTranscriptNotAvailableLanguageError) {
      return NextResponse.json(
        {
          error: `Transcript is not available in the requested language (${error.lang}).`,
        },
        { status: 404 },
      );
    }

    if (error instanceof YoutubeTranscriptTooManyRequestError) {
      return NextResponse.json(
        {
          error:
            "YouTube is rate-limiting requests. Please wait a moment and try again.",
        },
        { status: 429 },
      );
    }

    console.error("Transcript fetch error:", error);

    return NextResponse.json(
      {
        error:
          "Something went wrong while fetching the transcript. Please try again.",
      },
      { status: 500 },
    );
  }
}
