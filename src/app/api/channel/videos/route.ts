import { NextResponse } from "next/server";
import {
  fetchChannelVideos,
  isValidYouTubeChannelInput,
} from "@/lib/youtube-channel";

export async function POST(request: Request) {
  let body: { url?: string };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body. Expected JSON with a url field." },
      { status: 400 },
    );
  }

  const url = body.url?.trim();

  if (!url) {
    return NextResponse.json(
      { error: "Please enter a YouTube channel URL." },
      { status: 400 },
    );
  }

  if (!isValidYouTubeChannelInput(url)) {
    return NextResponse.json(
      {
        error:
          "That doesn't look like a valid YouTube channel URL. Try a link like https://www.youtube.com/@channelname",
      },
      { status: 400 },
    );
  }

  try {
    const videos = await fetchChannelVideos(url);

    if (videos.length === 0) {
      return NextResponse.json(
        { error: "No videos were found for this channel." },
        { status: 404 },
      );
    }

    return NextResponse.json({ videos, total: videos.length });
  } catch (error) {
    console.error("Channel videos fetch error:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Something went wrong while fetching channel videos.",
      },
      { status: 500 },
    );
  }
}
