import Link from "next/link";
import { notFound } from "next/navigation";
import { getPostById, getPostImages } from "@/lib/db";
import { updatePostAction } from "../../actions";
import PostFormFields from "../../PostFormFields";
import { resolveInstagramHandles } from "@/lib/social";

export default async function EditPostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const post = await getPostById(Number(id));
  if (!post) notFound();

  const galleryImages = await getPostImages(post.id);
  const updateWithId = updatePostAction.bind(null, post.id);

  // What the Instagram post would use right now: the saved list if there is one,
  // otherwise the accounts found in the article’s links.
  const planned = resolveInstagramHandles(post);
  const collabValue = [planned.instagramHandle, ...planned.collaboratorHandles]
    .filter((h): h is string => !!h)
    .map((h) => "@" + h)
    .join(", ");
  let tagList: string[] = [];
  try {
    tagList = post.tag_handles ? (JSON.parse(post.tag_handles) as string[]) : [];
  } catch {
    tagList = [];
  }
  const tagValue = tagList.map((h) => "@" + h).join(", ");
  const boxClasses =
    "mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-brand focus:outline-none";

  return (
    <div className="min-h-screen bg-cream">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto max-w-2xl px-6 py-4">
          <Link href="/admin" className="text-sm text-zinc-500 hover:underline">
            ← Back to admin
          </Link>
          <h1 className="font-display mt-1 text-xl font-bold text-ink">
            Edit Post
          </h1>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-6 py-8">
        <form action={updateWithId} className="space-y-5">
          <PostFormFields
            postId={post.id}
            defaultTitle={post.title}
            defaultBody={post.body}
            defaultCategory={post.category}
            defaultStatus={post.status === "scheduled" ? "draft" : post.status}
            defaultCreatedAt={post.created_at}
            currentImageUrl={post.image_url}
            currentImageCredit={post.image_credit}
            existingGalleryImages={galleryImages.map((img) => ({
              id: img.id,
              url: `/api/gallery/${img.id}`,
              credit: img.credit,
            }))}
          />
          <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="font-display text-base font-bold text-ink">Instagram</h2>
            <div>
              <label className="block text-sm font-medium text-zinc-700">Collaborators (up to 3)</label>
              <input
                type="text"
                name="collabs"
                defaultValue={collabValue}
                placeholder="@artist, @another"
                className={boxClasses}
              />
              <p className="mt-1 text-xs text-zinc-400">
                Invited as co-authors, so the post also appears on their page once they accept. Separate with commas.
              </p>
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-700">Tag in the caption (optional)</label>
              <input
                type="text"
                name="tags"
                defaultValue={tagValue}
                placeholder="@someone, @someone-else"
                className={boxClasses}
              />
              <p className="mt-1 text-xs text-zinc-400">
                Just @mentioned at the end of the caption, with no invite to accept. Anyone already a collaborator is skipped.
              </p>
            </div>
          </div>
          <button
            type="submit"
            className="rounded-full bg-brand px-5 py-2.5 text-sm font-medium text-white hover:bg-brand-dark"
          >
            Save Changes
          </button>
        </form>
      </main>
    </div>
  );
}
