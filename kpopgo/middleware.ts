import { NextResponse, type NextRequest } from "next/server";
import { LOCALES } from "@/lib/i18n";

/**
 * The locale tags that are not their own path, sent to the path they are.
 *
 * `zh-Hant` is written with a capital H because hreflang wants it that way,
 * and a URL path is case-sensitive, so the path is `/zh-hant`; `pt-BR` is the
 * same shape. The route once generated the segment from the tag, which with
 * `dynamicParams` off is not a redirect but a 404 — recorded under **The URL
 * segment is not the locale code** in CLAUDE.md and fixed there.
 *
 * What that fix could not undo is that Google had already collected those
 * URLs, and a crawler goes on asking for an address long after the page stops
 * existing. Search Console reports **82 pages as `찾을 수 없음(404)` against
 * 12 indexed**, and `/zh-Hant` and `/pt-BR` answer 404 in production today
 * while their lowercase forms answer 200. Those two tags cover 56 of the 82.
 *
 * A 404 and a 308 are not the same thing to say. The first says the site has
 * rotted, which is one of the three things an AdSense content review asks
 * about and the one a publisher can actually fix; the second says where the
 * page went and hands its history to the new address.
 *
 * **This cannot be a `redirects()` rule, and the reason is worth keeping.**
 * Next matches a redirect `source` case-insensitively, so a rule from
 * `/zh-Hant/:path*` also matches `/zh-hant/...` and sends it to itself.
 * Measured rather than reasoned about: with that rule in `next.config.ts`,
 * `/zh-hant/guides/…` answered 308 and `curl -L` gave up at five hops —
 * every Chinese and Brazilian page on the site in an infinite loop, from a
 * change whose entire purpose was to stop pages 404ing. A comparison in
 * JavaScript is case-sensitive and cannot do that.
 *
 * The pairs are derived from the register, so an eleventh locale whose tag
 * and prefix disagree is covered by existing rather than by somebody
 * remembering this file.
 */
const CASED = Object.values(LOCALES)
  .filter((l) => l.prefix && `/${l.tag}` !== l.prefix)
  .map((l) => ({ from: `/${l.tag}`, to: l.prefix }));

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  for (const { from, to } of CASED) {
    // Exact segment, so `/zh-Hantastic` is not a Chinese page.
    if (pathname === from || pathname.startsWith(`${from}/`)) {
      const url = request.nextUrl.clone();
      url.pathname = to + pathname.slice(from.length);
      return NextResponse.redirect(url, 308);
    }
  }

  // Anything the matcher let through that is not one of those — the lowercase
  // form, if the matcher turns out to be case-insensitive too — is served as
  // it was asked for. This is the half that makes the loop impossible.
  return NextResponse.next();
}

export const config = {
  matcher: ["/zh-Hant", "/zh-Hant/:path*", "/pt-BR", "/pt-BR/:path*"],
};
