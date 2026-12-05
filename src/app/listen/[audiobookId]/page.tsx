import { ListenPlayer } from "@/components/audiobook/listen-player";

export default async function ListenPage({
  params,
}: {
  params: Promise<{ audiobookId: string }>;
}) {
  const { audiobookId } = await params;
  return <ListenPlayer audiobookId={audiobookId} />;
}
