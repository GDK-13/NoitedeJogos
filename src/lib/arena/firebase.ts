"use client";

import type { Database } from "firebase/database";

interface RuntimeConfig {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
  databaseURL?: string;
  emulator?: boolean;
}

declare global {
  interface Window {
    __ARENA_FIREBASE__?: RuntimeConfig;
  }
}

export function getFirebaseConfig(): RuntimeConfig {
  if (typeof window !== "undefined" && window.__ARENA_FIREBASE__) {
    return window.__ARENA_FIREBASE__;
  }
  return {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
  };
}

export function isFirebaseConfigured(): boolean {
  const config = getFirebaseConfig();
  return Boolean(config.apiKey && config.databaseURL);
}

type Session = {
  db: Database;
  uid: string;
  authenticated: boolean;
};

let sessionPromise: Promise<Session> | null = null;
let serverOffset = 0;

export function serverNow(): number {
  return Date.now() + serverOffset;
}

export async function getSession(): Promise<Session> {
  if (sessionPromise) return sessionPromise;
  sessionPromise = (async () => {
    const config = getFirebaseConfig();
    if (!config.apiKey || !config.databaseURL) {
      throw new Error("Firebase não configurado");
    }
    const { initializeApp } = await import("firebase/app");
    const { getDatabase, ref, onValue } = await import("firebase/database");
    const { getAuth, signInAnonymously } = await import("firebase/auth");

    const app = initializeApp(config, "arena");
    const db = getDatabase(app);
    const auth = getAuth(app);

    if (config.emulator) {
      try {
        const { connectDatabaseEmulator } = await import("firebase/database");
        const { connectAuthEmulator } = await import("firebase/auth");
        connectDatabaseEmulator(db, "127.0.0.1", 9000);
        connectAuthEmulator(auth, "http://127.0.0.1:9099");
      } catch (error) {
        console.warn("Não foi possível conectar ao emulador do Firebase.", error);
      }
    }

    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
    } catch (error) {
      console.error("anonymous auth", error);
      // Modo de compatibilidade: regras abertas permitem jogar sem login.
    }

    let uid = auth.currentUser?.uid ?? "";
    if (!uid) {
      uid = "local_" + Math.random().toString(36).slice(2, 12);
    }

    try {
      onValue(ref(db, ".info/serverTimeOffset"), (snapshot) => {
        const value = snapshot.val();
        if (typeof value === "number") serverOffset = value;
      }, (error) => console.error("server offset", error), { onlyOnce: true });
    } catch {
      /* ignore */
    }

    return { db, uid, authenticated: Boolean(auth.currentUser) };
  })();
  return sessionPromise;
}

export async function resetSession(): Promise<void> {
  sessionPromise = null;
}
