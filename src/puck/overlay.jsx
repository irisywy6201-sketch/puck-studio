// Which Overlay (popup / drawer) is open on the current page. Provided by the page Root.
import { createContext, useContext } from "react";

export const OverlayContext = createContext({
  openId: null,
  open: () => {}, // (overlayId, clickEvent) => void
  close: () => {},
});

export const useOverlay = () => useContext(OverlayContext);
