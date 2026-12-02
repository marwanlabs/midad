"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { BarChart3, GraduationCap, Highlighter } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { HighlightReviewDeck } from "@/components/review/highlight-review-deck";
import { VocabFlashcardDeck } from "@/components/review/vocab-flashcard-deck";
import { TimeSpentView } from "@/components/review/time-spent-view";

function ReviewPageContent() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab");
  const defaultTab =
    initialTab === "vocab" || initialTab === "stats" ? initialTab : "highlights";

  const [tab, setTab] = useState<string>(defaultTab);
  const [statsRefreshKey, setStatsRefreshKey] = useState(0);

  return (
    <div className="min-h-dvh pb-20 md:pb-8">
      <AppHeader />

      <main className="mx-auto max-w-5xl px-4 py-6 md:ps-64">
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight">Daily Review</h1>
          <p className="text-sm text-muted-foreground">
            Spaced-repetition flashcards for your vocabulary and Readwise-style swipe review for your highlights.
          </p>
        </div>

        <Tabs value={tab} onValueChange={setTab} className="space-y-6">
          <TabsList className="grid w-full max-w-md grid-cols-3">
            <TabsTrigger value="highlights" className="gap-1.5">
              <Highlighter className="h-4 w-4" />
              <span>Highlights</span>
            </TabsTrigger>
            <TabsTrigger value="vocab" className="gap-1.5">
              <GraduationCap className="h-4 w-4" />
              <span>Flashcards</span>
            </TabsTrigger>
            <TabsTrigger value="stats" className="gap-1.5">
              <BarChart3 className="h-4 w-4" />
              <span>Time Spent</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="highlights" className="mt-0">
            <HighlightReviewDeck
              onSessionChange={() => setStatsRefreshKey((k) => k + 1)}
            />
          </TabsContent>

          <TabsContent value="vocab" className="mt-0">
            <VocabFlashcardDeck
              onSessionChange={() => setStatsRefreshKey((k) => k + 1)}
            />
          </TabsContent>

          <TabsContent value="stats" className="mt-0">
            <TimeSpentView refreshKey={statsRefreshKey} />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

export default function ReviewPage() {
  return (
    <Suspense fallback={null}>
      <ReviewPageContent />
    </Suspense>
  );
}
