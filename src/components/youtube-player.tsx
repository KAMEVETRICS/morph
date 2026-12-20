"use client";

import { Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";

interface YTPlayerInstance {
  seekTo?: (seconds: number, allowSeekAhead?: boolean) => void;
  playVideo?: () => void;
  pauseVideo?: () => void;
  getCurrentTime?: () => number;
  getPlayerState?: () => number;
  destroy?: () => void;
}

interface YTGlobal {
  Player: new (
    element: HTMLElement | string,
    options: {
      host?: string;
      videoId: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (ev: { target: YTPlayerInstance }) => void;
        onStateChange?: (ev: { data: number; target: YTPlayerInstance }) => void;
        onError?: (ev: { data: number }) => void;
      };
    },
  ) => YTPlayerInstance;
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
    __morphYtApiPromise?: Promise<YTGlobal | null>;
  }
}

function loadYouTubeIframeApi(): Promise<YTGlobal | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (window.__morphYtApiPromise) return window.__morphYtApiPromise;

  window.__morphYtApiPromise = new Promise((resolve) => {
    const timeout = window.setTimeout(() => resolve(window.YT?.Player ? window.YT : null), 5000);
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timeout);
      prevReady?.();
      resolve(window.YT ?? null);
    };

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]',
    );
    if (!existing) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.onerror = () => {
        window.clearTimeout(timeout);
        resolve(null);
      };
      document.head.appendChild(script);
    }
  });

  return window.__morphYtApiPromise;
}

export interface SeekCommand {
  seconds: number;
  nonce: number;
}

interface SingleMountYouTubePlayerProps {
  videoId: string;
  title: string;
  seekCommand: SeekCommand | null;
  onPlaybackUpdate: (state: { currentTime: number; isPlaying: boolean }) => void;
}

/**
 * Single-mounted YouTube player that seeks in-place via YT.Player / postMessage
 * instead of unmounting/reloading the iframe, tracks real playback time & state
 * without letting an idle/unstarted player overwrite explicit seeks, and falls back
 * gracefully if a video owner disables third-party embeds (error 101/150).
 */
export function SingleMountYouTubePlayer({
  videoId,
  title,
  seekCommand,
  onPlaybackUpdate,
}: SingleMountYouTubePlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const readyRef = useRef(false);
  const pendingSeekRef = useRef<number | null>(null);
  const lastPlayerTimeRef = useRef<number>(0);
  const lastPlayerStateRef = useRef<number>(-1);
  const hasStartedPlayingRef = useRef<boolean>(false);
  const onPlaybackUpdateRef = useRef(onPlaybackUpdate);

  const [embedBlockedForId, setEmbedBlockedForId] = useState<string | null>(null);
  const embedBlocked = embedBlockedForId === videoId;

  useEffect(() => {
    onPlaybackUpdateRef.current = onPlaybackUpdate;
  }, [onPlaybackUpdate]);

  useEffect(() => {
    let cancelled = false;
    readyRef.current = false;
    lastPlayerTimeRef.current = 0;
    lastPlayerStateRef.current = -1;
    hasStartedPlayingRef.current = false;

    const mountNode = containerRef.current;
    if (!mountNode) return;

    mountNode.innerHTML = "";
    const slot = document.createElement("div");
    slot.style.width = "100%";
    slot.style.height = "100%";
    mountNode.appendChild(slot);

    let pollTimer: number | null = null;

    const startPolling = (player: YTPlayerInstance) => {
      if (pollTimer !== null) window.clearInterval(pollTimer);
      pollTimer = window.setInterval(() => {
        try {
          const st = typeof player.getPlayerState === "function" ? player.getPlayerState() : -1;
          const t = typeof player.getCurrentTime === "function" ? player.getCurrentTime() : 0;
          if (!Number.isFinite(t)) return;

          const playing = st === 1;
          if (playing) hasStartedPlayingRef.current = true;

          // Never overwrite user's seek position with 0 when player is still unstarted (-1) or cued (5)
          const playerActiveOrMoved =
            playing ||
            (hasStartedPlayingRef.current && Math.abs(t - lastPlayerTimeRef.current) > 0.25) ||
            (st === 2 && lastPlayerStateRef.current === 1);

          lastPlayerStateRef.current = st;
          if (playerActiveOrMoved) {
            lastPlayerTimeRef.current = t;
            onPlaybackUpdateRef.current({ currentTime: t, isPlaying: playing });
          }
        } catch {
          // ignore cross-origin transient access errors
        }
      }, 450);
    };

    const mountFallbackIframe = () => {
      if (cancelled || !mountNode) return;
      mountNode.innerHTML = "";
      const iframe = document.createElement("iframe");
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const params = new URLSearchParams({
        rel: "0",
        modestbranding: "1",
        enablejsapi: "1",
        ...(origin ? { origin } : {}),
      });
      iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?${params.toString()}`;
      iframe.title = title;
      iframe.allow =
        "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
      iframe.allowFullscreen = true;
      iframeRef.current = iframe;
      mountNode.appendChild(iframe);
    };

    void loadYouTubeIframeApi().then((YT) => {
      if (cancelled) return;
      if (!YT?.Player) {
        mountFallbackIframe();
        return;
      }

      try {
        const origin = typeof window !== "undefined" ? window.location.origin : undefined;
        const player = new YT.Player(slot, {
          host: "https://www.youtube-nocookie.com",
          videoId,
          playerVars: {
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            enablejsapi: 1,
            ...(origin ? { origin } : {}),
          },
          events: {
            onReady: (ev) => {
              if (cancelled) return;
              playerRef.current = ev.target;
              readyRef.current = true;
              startPolling(ev.target);
              if (pendingSeekRef.current !== null) {
                const sec = pendingSeekRef.current;
                pendingSeekRef.current = null;
                ev.target.seekTo?.(sec, true);
                ev.target.playVideo?.();
              }
            },
            onStateChange: (ev) => {
              if (cancelled) return;
              const st = ev.data;
              const playing = st === 1;
              if (playing) hasStartedPlayingRef.current = true;
              const t =
                typeof ev.target.getCurrentTime === "function" ? ev.target.getCurrentTime() : 0;

              lastPlayerStateRef.current = st;
              // Only report real playback/pause updates once playback actually started or seek moved t > 0
              if (playing || (st === 2 && (hasStartedPlayingRef.current || t > 0))) {
                const safeT = Number.isFinite(t) ? t : 0;
                lastPlayerTimeRef.current = safeT;
                onPlaybackUpdateRef.current({ currentTime: safeT, isPlaying: playing });
              }
            },
            onError: (ev) => {
              if (cancelled) return;
              // 100 = removed/private, 101 & 150 = owner disabled embed playback
              if (ev.data === 100 || ev.data === 101 || ev.data === 150) {
                if (pollTimer !== null) window.clearInterval(pollTimer);
                setEmbedBlockedForId(videoId);
              }
            },
          },
        });
        playerRef.current = player;
      } catch {
        mountFallbackIframe();
      }
    });

    return () => {
      cancelled = true;
      if (pollTimer !== null) window.clearInterval(pollTimer);
      try {
        playerRef.current?.destroy?.();
      } catch {
        // ignore destroy errors
      }
      playerRef.current = null;
      iframeRef.current = null;
      readyRef.current = false;
    };
  }, [videoId, title]);

  // Perform smooth in-place seek whenever seekCommand updates
  useEffect(() => {
    if (!seekCommand || embedBlocked) return;
    const secs = Math.max(0, Math.floor(seekCommand.seconds));
    lastPlayerTimeRef.current = secs;

    if (readyRef.current && playerRef.current?.seekTo) {
      try {
        playerRef.current.seekTo(secs, true);
        playerRef.current.playVideo?.();
        return;
      } catch {
        // fall through to postMessage
      }
    } else {
      pendingSeekRef.current = secs;
    }

    const win = iframeRef.current?.contentWindow;
    if (win) {
      try {
        win.postMessage(
          JSON.stringify({ event: "command", func: "seekTo", args: [secs, true] }),
          "*",
        );
        win.postMessage(
          JSON.stringify({ event: "command", func: "playVideo", args: [] }),
          "*",
        );
      } catch {
        // ignore postMessage errors
      }
    }
  }, [embedBlocked, seekCommand]);

  if (embedBlocked) {
    const startSec = seekCommand ? Math.max(0, Math.floor(seekCommand.seconds)) : 0;
    const ytHref = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}${startSec > 0 ? `&t=${startSec}s` : ""}`;
    return (
      <a
        href={ytHref}
        target="_blank"
        rel="noreferrer"
        className="morph-video-thumb-bg"
        role="img"
        aria-label={`${title} — Open on YouTube`}
        style={{ backgroundImage: `url("https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg")` }}
      >
        <span className="morph-thumb-overlay">
          <Play size={14} fill="currentColor" />
          <span>Embed disabled by creator · Open on YouTube</span>
        </span>
      </a>
    );
  }

  return <div ref={containerRef} className="morph-video-frame" aria-label={title} />;
}
