/**
 * Re-chunks and re-embeds one knowledge-base article with the given client.
 * Shared by the `reindexKbArticle` server function (user client, RLS) and by
 * server jobs such as the marketplace live-data sync (admin client).
 */
import { sbAny } from "@/lib/supabase/untyped";
import { chunkText } from "./chunk";

type AnyClient = Parameters<typeof sbAny>[0];

export async function indexKbArticle(client: AnyClient, articleId: string): Promise<number> {
  const supabase = sbAny(client);
  const { data: aRow, error: aErr } = await supabase
    .from("kb_articles" as never)
    .select("id, workspace_id, title, summary, content_md")
    .eq("id", articleId)
    .single();
  if (aErr) throw new Error(aErr.message);
  const article = aRow as unknown as {
    id: string;
    workspace_id: string;
    title: string;
    summary: string | null;
    content_md: string;
  };

  // Prepend title+summary so retrieval matches even from the header.
  const header = [article.title, article.summary].filter(Boolean).join("\n\n");
  const body = article.content_md || "";
  const chunks = chunkText(header ? `${header}\n\n${body}` : body);

  const { getVectorStore } = await import("./vector-stores/factory");
  const store = getVectorStore(supabase);

  // Remove old chunks via the abstraction (so a swapped backend cleans itself).
  await store.deleteArticleChunks(article.id);

  if (chunks.length) {
    const { embedTexts, EMBED_MODEL } = await import("./embed.server");
    const vectors = await embedTexts(chunks.map((c) => c.content));
    await store.replaceArticleChunks(
      article.id,
      chunks.map((c, i) => ({
        articleId: article.id,
        workspaceId: article.workspace_id,
        chunkIndex: c.index,
        content: c.content,
        tokens: c.tokens,
        embedding: vectors[i],
        embeddingModel: EMBED_MODEL,
      })),
    );
  }

  await supabase
    .from("kb_articles" as never)
    .update({ last_indexed_at: new Date().toISOString(), needs_reindex: false } as never)
    .eq("id", article.id);

  return chunks.length;
}
