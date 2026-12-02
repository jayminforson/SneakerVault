import { permanentRedirect } from "next/navigation";
import { productPath } from "@/lib/seo";

// Old product address (/sneaker?id=…). Permanently redirects to the clean
// /sneakers/<id> page so shared links and existing search results carry over.
export default async function OldSneakerRoute({ searchParams }: { searchParams: Promise<{ id?: string | string[] }> }) {
  const { id } = await searchParams;
  const value = Array.isArray(id) ? id[0] : id;
  permanentRedirect(value ? productPath(value) : "/shop");
}
