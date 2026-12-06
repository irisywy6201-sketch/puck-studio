// Context that tells renderers which project/page they are in, the project shell (sidebar menu),
// the list of pages (for "page" link fields), and how to navigate.
import { createContext, useContext } from "react";

export const NavContext = createContext({
  mode: "preview", // "edit" | "preview"
  pid: "",
  pageId: "",
  pages: [], // [{ id, name }]
  shell: null,
  go: () => {}, // (pageId) => void  — preview: navigate
  hint: () => {}, // ({ pageId }) => void — editor: explain where the click would go
});

export const useNav = () => useContext(NavContext);

/** Returns an onClick handler for a "page" link field, or undefined when there is no link. */
export function useLink(pageId) {
  const nav = useNav();
  if (!pageId) return undefined;
  return (e) => {
    e?.preventDefault?.();
    if (nav.mode === "edit") nav.hint({ pageId });
    else nav.go(pageId);
  };
}
