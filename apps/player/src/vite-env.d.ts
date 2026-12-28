/// <reference types="vite/client" />
import type { VRMStageProject } from "@vrmstage/project-schema";

declare global {
  interface Window {
    __VRMSTAGE_PROJECT__?: VRMStageProject;
    __VRMSTAGE_EMBEDDED_ASSETS__?: Record<string, { mime: string; base64: string }>;
  }
}

export {};
