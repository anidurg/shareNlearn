// Build 28 renders these URLs directly from capacitor://localhost.
// Use the fixed public image host only for the linked Netlify site.
export function imageUrl(kind: "photos" | "circle-covers", key: string) {
  const origin = process.env.SITE_NAME === "share-n-learn" && !process.env.NETLIFY_DEV ? "https://share-n-learn.netlify.app" : "";
  return origin + "/api/" + kind + "/" + encodeURIComponent(key);
}
