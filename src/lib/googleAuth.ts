import { useEffect, useState } from "react";
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import { auth } from "@/src/lib/firebase";
import type { AppLanguage } from "@/src/lib/storage";

export interface GoogleUserProfile {
  readonly uid: string;
  readonly email: string;
  readonly emailVerified: boolean;
  readonly displayName: string;
  readonly photoURL: string;
}

export function mapFirebaseUserToProfile(
  user: User | null
): GoogleUserProfile | null {
  if (!user || !user.email) return null;
  return {
    uid: user.uid,
    email: user.email,
    emailVerified: user.emailVerified,
    displayName: user.displayName || user.email,
    photoURL: user.photoURL || "",
  };
}

export function subscribeGoogleAuth(
  cb: (profile: GoogleUserProfile | null) => void
): () => void {
  return onAuthStateChanged(auth, (user) => {
    cb(mapFirebaseUserToProfile(user));
  });
}

export function useGoogleAuthUser(): {
  user: GoogleUserProfile | null;
  ready: boolean;
} {
  const [user, setUser] = useState<GoogleUserProfile | null>(() =>
    mapFirebaseUserToProfile(auth.currentUser)
  );
  const [ready, setReady] = useState<boolean>(false);

  useEffect(() => {
    const unsub = subscribeGoogleAuth((profile) => {
      setUser(profile);
      setReady(true);
    });
    return unsub;
  }, []);

  return { user, ready };
}

export async function signInWithGooglePopup(
  language: AppLanguage,
  options?: { forceAccountSelect?: boolean }
): Promise<{ ok: true; user: GoogleUserProfile } | { ok: false; error: string }> {
  const isEn = language === "en";
  try {
    const provider = new GoogleAuthProvider();
    provider.addScope("email");
    provider.addScope("profile");
    if (options?.forceAccountSelect) {
      provider.setCustomParameters({ prompt: "select_account" });
    }
    const cred = await signInWithPopup(auth, provider);
    const profile = mapFirebaseUserToProfile(cred.user);
    if (!profile) {
      return {
        ok: false,
        error: isEn
          ? "Google account did not return an email address."
          : "Tài khoản Google chưa trả về địa chỉ email.",
      };
    }
    return { ok: true, user: profile };
  } catch (err) {
    const code =
      err && typeof err === "object" && "code" in err
        ? String((err as { code?: unknown }).code || "")
        : "";
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
      return {
        ok: false,
        error: isEn
          ? "Google sign-in window was closed before completing."
          : "Bạn đã đóng cửa sổ đăng nhập Google trước khi hoàn tất.",
      };
    }
    if (code === "auth/popup-blocked") {
      return {
        ok: false,
        error: isEn
          ? "Browser blocked the Google sign-in popup. Please allow popups for this site."
          : "Trình duyệt đang chặn cửa sổ đăng nhập Google. Vui lòng cho phép popup cho trang này.",
      };
    }
    return {
      ok: false,
      error: isEn
        ? "Could not sign in with Google right now. Please try again."
        : "Chưa đăng nhập được Google lúc này. Bạn thử lại nhé.",
    };
  }
}

export async function signOutGoogle(): Promise<void> {
  await signOut(auth);
}