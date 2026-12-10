"use client";

// Client-only, like the old single-page app: the studio fetches everything from /api in the browser.
import dynamic from "next/dynamic";

const View = dynamic(() => import("@/views/ProjectsPage"), { ssr: false });

export default function Page() {
  return <View />;
}
