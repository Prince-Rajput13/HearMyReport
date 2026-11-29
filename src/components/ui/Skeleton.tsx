"use client";

import React from "react";

export function SkeletonLine({ className = "h-4 w-full" }: { className?: string }) {
  return (
    <div
      className={`bg-line/60 rounded-control animate-pulse ${className}`}
      aria-hidden="true"
    />
  );
}

export function BriefingSkeleton() {
  return (
    <div className="space-y-8 w-full max-w-[720px]" aria-label="Loading report briefing" role="status">
      <div className="space-y-2">
        <SkeletonLine className="h-9 w-56" />
        <SkeletonLine className="h-4 w-36" />
      </div>

      <div className="bg-paper rounded-panel border border-line p-6 space-y-4">
        <SkeletonLine className="h-5 w-44" />
        <SkeletonLine className="h-14 w-full" />
        <SkeletonLine className="h-14 w-full" />
        <SkeletonLine className="h-14 w-full" />
      </div>

      <div className="bg-paper rounded-panel border border-line divide-y divide-line">
        <div className="p-4 flex items-center justify-between">
          <SkeletonLine className="h-5 w-48" />
          <SkeletonLine className="h-5 w-10" />
        </div>
        <div className="p-4 flex items-center justify-between">
          <SkeletonLine className="h-5 w-40" />
          <SkeletonLine className="h-5 w-10" />
        </div>
      </div>
    </div>
  );
}

export function HistorySkeleton() {
  return (
    <div className="space-y-4" aria-label="Loading past reports" role="status">
      {[1, 2].map((idx) => (
        <div key={idx} className="bg-paper rounded-panel border border-line p-6 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-2 flex-1">
              <SkeletonLine className="h-5 w-64" />
              <SkeletonLine className="h-3.5 w-40" />
            </div>
            <div className="flex items-center gap-2">
              <SkeletonLine className="h-10 w-28" />
              <SkeletonLine className="h-10 w-16" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
