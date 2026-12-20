"use client";

import {
  createEmptyControls,
  type WorkspaceControlState,
} from "@/lib/workspace-store";
import { createContext, useContext } from "react";

export interface PlaybackSyncState {
  currentTime: number;
  isPlaying: boolean;
  hasInteracted: boolean;
  platform: "youtube" | "tiktok";
  isExternalOnly: boolean;
  externalUrl?: string;
  activeChapterSec: number | null;
}

export interface WorkspaceRuntimeContextValue {
  controls: WorkspaceControlState;
  updateControls: (updater: (prev: WorkspaceControlState) => WorkspaceControlState) => void;
  playback: PlaybackSyncState;
  seekTo: (seconds: number) => void;
}

const DEFAULT_CONTEXT: WorkspaceRuntimeContextValue = {
  controls: createEmptyControls(),
  updateControls: () => {},
  playback: {
    currentTime: 0,
    isPlaying: false,
    hasInteracted: false,
    platform: "youtube",
    isExternalOnly: false,
    activeChapterSec: null,
  },
  seekTo: () => {},
};

export const WorkspaceRuntimeContext =
  createContext<WorkspaceRuntimeContextValue>(DEFAULT_CONTEXT);

export function useWorkspaceRuntime(): WorkspaceRuntimeContextValue {
  return useContext(WorkspaceRuntimeContext);
}
