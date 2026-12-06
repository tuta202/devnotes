import type { MetadataRoute } from "next";

// A notebook: nothing here is meant to be found by search engines. (A shared note also says so in its own metadata.)
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
