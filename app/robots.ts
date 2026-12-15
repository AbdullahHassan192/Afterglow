import type { MetadataRoute } from "next";
import { siteUrl } from "./site-url";

// Guest, projector, newspaper and studio links are private. Their pages also say noindex.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/studio", "/checkout", "/join/", "/screen/", "/paper/", "/review", "/w/"] },
    sitemap: siteUrl + "/sitemap.xml",
  };
}
