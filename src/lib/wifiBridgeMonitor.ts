/**
 * Browser Wi-Fi & Online Auto-Bridge Network Monitor.
 *
 * Uses `navigator.onLine` + optional Network Information API (`navigator.connection`)
 * to auto-enable Google AI on Wi-Fi/Ethernet and gracefully fall back to online check
 * on Safari/iOS/browsers that omit `connection.type`.
 */

import {
  evaluateAutoBridgeNetwork,
  type AutoBridgeNetworkState,
} from "../shared/selfPlayTrainer";

interface NavigatorConnectionLike {
  type?: string;
  effectiveType?: string;
  saveData?: boolean;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

type NavigatorWithConnection = Navigator & {
  connection?: NavigatorConnectionLike;
  mozConnection?: NavigatorConnectionLike;
  webkitConnection?: NavigatorConnectionLike;
};

function getConnectionObject(): NavigatorConnectionLike | null {
  if (typeof navigator === "undefined") return null;
  const nav = navigator as NavigatorWithConnection;
  return nav.connection ?? nav.mozConnection ?? nav.webkitConnection ?? null;
}

export function readAutoBridgeNetworkState(
  autoEnabled: boolean
): AutoBridgeNetworkState {
  if (typeof navigator === "undefined") {
    return evaluateAutoBridgeNetwork({
      isOnline: false,
      autoEnabled,
    });
  }
  const conn = getConnectionObject();
  return evaluateAutoBridgeNetwork({
    isOnline: navigator.onLine !== false,
    connectionType: conn?.type ?? null,
    effectiveType: conn?.effectiveType ?? null,
    saveData: Boolean(conn?.saveData),
    autoEnabled,
  });
}

export function subscribeAutoBridgeNetwork(
  autoEnabled: boolean,
  onChange: (state: AutoBridgeNetworkState) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const emit = () => onChange(readAutoBridgeNetworkState(autoEnabled));
  const conn = getConnectionObject();

  window.addEventListener("online", emit);
  window.addEventListener("offline", emit);
  conn?.addEventListener?.("change", emit);

  emit();

  return () => {
    window.removeEventListener("online", emit);
    window.removeEventListener("offline", emit);
    conn?.removeEventListener?.("change", emit);
  };
}