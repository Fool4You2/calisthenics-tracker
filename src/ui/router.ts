// Minimal hash router: works on any static host (GitHub Pages included) with no rewrites.
import { useEffect, useState } from "react";

export interface Route {
  parts: string[];
  query: URLSearchParams;
}

function parse(): Route {
  const raw = window.location.hash.replace(/^#\/?/, "");
  const [path, qs = ""] = raw.split("?");
  return { parts: path.split("/").filter(Boolean).map(decodeURIComponent), query: new URLSearchParams(qs) };
}

export function useRoute(): Route {
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const on = () => {
      setRoute(parse());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

export function navigate(path: string) {
  window.location.hash = path.startsWith("/") ? path : `/${path}`;
}

/** Opening the site itself (not a link to one of its screens) starts on the welcome screen. */
export function startOnWelcome() {
  if (parse().parts.length === 0) window.history.replaceState(null, "", "#/welcome");
}

export const href = (path: string) => `#${path.startsWith("/") ? path : `/${path}`}`;
