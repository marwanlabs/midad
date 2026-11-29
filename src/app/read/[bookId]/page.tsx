import { Suspense } from "react";
import { EpubReader } from "@/components/epub-reader";

export default async function ReadBookPage({
  params,
}: {
  params: Promise<{ bookId: string }>;
}) {
  const { bookId } = await params;

  return (
    <Suspense
      fallback={
        <div className="flex h-dvh items-center justify-center text-sm text-muted-foreground">
          Loading reader...
        </div>
      }
    >
      <EpubReader bookId={bookId} />
    </Suspense>
  );
}
