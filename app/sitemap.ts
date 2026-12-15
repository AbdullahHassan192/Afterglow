import type { MetadataRoute } from "next";
import { siteUrl } from "./site-url";

const paths = ["/", "/examples", "/pricing", "/help", "/contact", "/privacy", "/terms", "/refunds"];

export default function sitemap(): MetadataRoute.Sitemap {
  return paths.map((path) => ({ url: siteUrl + path }));
}
