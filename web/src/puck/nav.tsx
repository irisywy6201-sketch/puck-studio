// Context that tells renderers which project/page they are in, the project shell (sidebar menu),
// the list of pages (for "page" link fields), and how to navigate.
import { createContext, useContext } from "react";
import type { Entity, Shell } from "../lib/api";

export type NavValue = {
  mode: "edit" | "preview";
  pid: string;
  pageId: string;
  pages: { id: string; name: string }[];
  shell: Shell | null;
  /** Project data model (bound tables / details / forms read it). */
  entities: Entity[];
  /** URL query of the current page (detail pages read ?id=). */
  query: Record<string, string>;
  /** Spec note numbers by component id, and whether pins are shown (always shown in the editor). */
  notes: Record<string, number>;
  showNotes: boolean;
  /** Preview only: component to outline (?focus=<id>, links from the design review). */
  focusId?: string;
  /** preview: navigate to a page (params become the query string, e.g. { id: "SO-1" }) */
  go: (pageId: string, params?: Record<string, string>) => void;
  /** editor: explain where the click would go */
  hint: (opts: { pageId?: string; message?: string }) => void;
};

export const NavContext = createContext<NavValue>({
  mode: "preview",
  pid: "",
  pageId: "",
  pages: [],
  shell: null,
  entities: [],
  query: {},
  notes: {},
  showNotes: false,
  go: () => {},
  hint: () => {},
});

export const useNav = () => useContext(NavContext);

/** Returns an onClick handler for a "page" link field, or undefined when there is no link. */
export function useLink(pageId?: string, params?: Record<string, string>) {
  const nav = useNav();
  if (!pageId) return undefined;
  return (e?: { preventDefault?: () => void }) => {
    e?.preventDefault?.();
    if (nav.mode === "edit") nav.hint({ pageId });
    else nav.go(pageId, params);
  };
}
