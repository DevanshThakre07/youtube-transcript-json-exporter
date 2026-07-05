"use client";

import { useState } from "react";
import ChannelExporter from "@/components/ChannelExporter";
import SingleVideoExporter from "@/components/SingleVideoExporter";

type ExportMode = "single" | "channel";

export default function TranscriptExporter() {
  const [mode, setMode] = useState<ExportMode>("single");

  return (
    <div className="relative mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 pb-16 pt-20 sm:px-6 sm:pt-16">
      <div className="absolute right-4 top-4 sm:right-6 sm:top-6">
        <button
          type="button"
          onClick={() =>
            setMode((current) => (current === "single" ? "channel" : "single"))
          }
          className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
        >
          {mode === "single" ? "channel.json" : "video.json"}
        </button>
      </div>

      {mode === "single" ? <SingleVideoExporter /> : <ChannelExporter />}
    </div>
  );
}
