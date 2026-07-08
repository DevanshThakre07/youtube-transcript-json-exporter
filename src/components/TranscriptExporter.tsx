"use client";

import { useState } from "react";
import ChannelExporter from "@/components/ChannelExporter";
import ExtractionExporter from "@/components/ExtractionExporter";
import SingleVideoExporter from "@/components/SingleVideoExporter";

type ExportMode = "single" | "channel" | "extraction";

const MODE_BUTTONS: Array<{ id: ExportMode; label: string }> = [
  { id: "single", label: "video.json" },
  { id: "channel", label: "channel.json" },
  { id: "extraction", label: "extraction" },
];

export default function TranscriptExporter() {
  const [mode, setMode] = useState<ExportMode>("single");

  return (
    <div className="relative mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 pb-16 pt-24 sm:px-6 sm:pt-20">
      <div className="absolute right-4 top-4 flex flex-wrap justify-end gap-2 sm:right-6 sm:top-6">
        {MODE_BUTTONS.map((button) => (
          <button
            key={button.id}
            type="button"
            onClick={() => setMode(button.id)}
            className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
              mode === button.id
                ? "border-red-600 bg-red-600 text-white"
                : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
            }`}
          >
            {button.label}
          </button>
        ))}
      </div>

      {mode === "single" && <SingleVideoExporter />}
      {mode === "channel" && <ChannelExporter />}
      {mode === "extraction" && <ExtractionExporter />}
    </div>
  );
}
