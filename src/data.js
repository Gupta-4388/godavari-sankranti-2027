import { useState, useEffect } from "react";
import { normalize } from "./model";
export const endpoint = import.meta.env.VITE_APPS_SCRIPT_URL?.trim() || "";
export const preview = !endpoint;
const prefix = "guide-v1:" + (endpoint || "preview") + ":";
export function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(prefix + key)) ?? fallback;
  } catch {
    return fallback;
  }
}
export function persist(key, value) {
  try {
    localStorage.setItem(prefix + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
export function useStored(key, initial) {
  const [value, set] = useState(() => read(key, initial));
  const [failed, fail] = useState(false);
  useEffect(() => fail(!persist(key, value)), [key, value]);
  return [value, set, failed];
}
export function useDirectory() {
  const [rows, set] = useState(() =>
    preview ? null : read("directory-v4", null),
  );
  const [state, status] = useState("loading");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let stopped = false,
      timer,
      controller,
      version = "",
      running = false,
      delay = 1000;
    async function update() {
      if (stopped || running || document.hidden) return;
      clearTimeout(timer);
      running = true;
      controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 22000);
      try {
        let data;
        if (!import.meta.env.VITE_APPS_SCRIPT_URL?.trim())
          data = (await import("./preview.json")).default;
        else {
          const url = new URL(endpoint);
          if (url.protocol !== "https:" && url.hostname !== "localhost")
            throw Error();
          if (version) url.searchParams.set("version", version);
          const response = await fetch(url, {
            cache: "no-store",
            signal: controller.signal,
            credentials: "omit",
          });
          if (!response.ok) throw Error();
          data = await response.json();
        }
        if (stopped) return;
        if (!data.unchanged) {
          const next = normalize(data);
          version = data.version || "";
          set(next);
          if (!preview) persist("directory-v4", next);
        }
        status("ready");
        delay = 1000;
      } catch {
        if (!stopped) {
          const backup = normalize((await import("./preview.json")).default);
          if (stopped) return;
          set((old) => old || backup);
          status("offline");
          delay = Math.min(delay * 3, 60000);
        }
      } finally {
        clearTimeout(timeout);
        running = false;
        if (!preview && !stopped) timer = setTimeout(update, delay);
      }
    }
    update();
    if (!preview) {
      document.addEventListener("visibilitychange", update);
      window.addEventListener("online", update);
    }
    return () => {
      stopped = true;
      clearTimeout(timer);
      controller?.abort();
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("online", update);
    };
  }, [attempt]);
  return { rows, state, retry: () => retry((x) => x + 1) };
}
export async function submit(payload) {
  if (preview) throw Error("This preview does not send requests.");
  let data;
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      credentials: "omit",
      redirect: "follow",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) throw Error();
    data = await res.json();
  } catch {
    throw Error("No confirmation received. Check your connection and retry.");
  }
  if (data.error) throw Error(data.error);
  return data;
}
export function track(action, category) {
  window.gtag?.("event", action, { category });
}
const id = import.meta.env.VITE_GA_ID;
if (!preview && /^G-[A-Z0-9]+$/.test(id)) {
  window.dataLayer = [];
  window.gtag = function () {
    window.dataLayer.push(arguments);
  };
  window.gtag("js", new Date());
  window.gtag("config", id, {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    page_location: location.origin,
  });
  const tag = document.createElement("script");
  tag.src = "https://www.googletagmanager.com/gtag/js?id=" + id;
  tag.async = true;
  document.head.append(tag);
}
