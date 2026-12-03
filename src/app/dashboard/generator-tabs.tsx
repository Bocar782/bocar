"use client";

import { useState } from "react";
import { AnalysisGenerator } from "./analysis-generator";
import { CourseGenerator } from "./course-generator";

export function GeneratorTabs({
  courseRemainingGenerations,
  courseLocked,
  analysisRemainingGenerations,
  analysisIsPro,
  initialTopic,
}: {
  courseRemainingGenerations: number;
  courseLocked: boolean;
  analysisRemainingGenerations: number;
  analysisIsPro: boolean;
  initialTopic?: string;
}) {
  const [tab, setTab] = useState<"course" | "analysis">("course");

  return (
    <div className="flex w-full flex-col items-start">
      <div className="mb-6 inline-flex rounded-lg border border-border-subtle bg-overlay/[0.03] p-0.5">
        <button
          type="button"
          onClick={() => setTab("course")}
          className={`rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors ${
            tab === "course"
              ? "bg-background-card text-foreground shadow-sm ring-1 ring-border-subtle"
              : "text-foreground-muted hover:text-foreground"
          }`}
        >
          Formation classique
        </button>
        <button
          type="button"
          onClick={() => setTab("analysis")}
          className={`rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors ${
            tab === "analysis"
              ? "bg-background-card text-foreground shadow-sm ring-1 ring-border-subtle"
              : "text-foreground-muted hover:text-foreground"
          }`}
        >
          Analyse approfondie
        </button>
      </div>

      {tab === "course" ? (
        <CourseGenerator
          remainingGenerations={courseRemainingGenerations}
          locked={courseLocked}
          initialTopic={initialTopic}
        />
      ) : (
        <AnalysisGenerator
          remainingGenerations={analysisRemainingGenerations}
          isPro={analysisIsPro}
        />
      )}
    </div>
  );
}
