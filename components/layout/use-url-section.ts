"use client";

import { useSearchParams } from "next/navigation";

export function useUrlSection<T extends string>(sections: readonly T[], fallback: T, parameter = "seccion") {
  const search = useSearchParams();
  const section = sections.find(item => item === search.get(parameter)) ?? fallback;

  function setSection(next: T) {
    const url = new URL(window.location.href);
    if (next === fallback) url.searchParams.delete(parameter);
    else url.searchParams.set(parameter, next);
    if (url.href !== window.location.href) window.history.pushState(null, "", url);
  }

  return [section, setSection] as const;
}
