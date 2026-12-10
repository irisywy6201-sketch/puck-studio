// Which Overlay (popup / drawer) is open on the current page. Provided by the page Root.
import { createContext, useContext } from "react";

export const OverlayContext = createContext<{
  openId: string | null;
  /** Open an Overlay by its props.id; the click event is used in the editor to find the canvas document. */
  open: (overlayId: string, e?: any) => void;
  close: () => void;
}>({
  openId: null,
  open: () => {},
  close: () => {},
});

export const useOverlay = () => useContext(OverlayContext);
