import React from "react";
import {
  BrainCircuit,
  Clapperboard,
  FolderOpen,
  MessageSquare,
  Sun,
  UserCog
} from "lucide-react";
import type { StudioTab } from "../store/useProjectStore";
import { CharacterStudioPanel } from "../components/CharacterStudioPanel";
import { AssetLibraryPanel } from "../components/AssetLibraryPanel";
import { LightingPhysicsPanel } from "../components/LightingPhysicsPanel";
import { CinematicChainPanel } from "../components/CinematicChainPanel";
import { DialogueHybridPanel } from "../components/DialogueHybridPanel";
import { GameplayAiPanel } from "../components/GameplayAiPanel";

export interface StudioPanelDescriptor {
  id: StudioTab;
  label: string;
  shortLabel: string;
  shortcut: string;
  icon: React.ReactNode;
  render: () => React.ReactNode;
}

/**
 * Registry / Strategy Pattern mapping each StudioTab to its panel metadata and renderer.
 * Eliminates conditional chains in App.tsx and keeps tabs self-contained.
 */
export const STUDIO_PANEL_REGISTRY: StudioPanelDescriptor[] = [
  {
    id: "character",
    label: "Estudio de Personajes (Avatar y Huesos)",
    shortLabel: "Avatar",
    shortcut: "1",
    icon: <UserCog className="h-3.5 w-3.5" />,
    render: () => <CharacterStudioPanel />
  },
  {
    id: "assets",
    label: "Biblioteca de Recursos y Presets Libres",
    shortLabel: "Recursos",
    shortcut: "2",
    icon: <FolderOpen className="h-3.5 w-3.5" />,
    render: () => <AssetLibraryPanel />
  },
  {
    id: "lighting",
    label: "Escenario, Iluminación, Post-FX y Físicas",
    shortLabel: "Escena/FX",
    shortcut: "3",
    icon: <Sun className="h-3.5 w-3.5" />,
    render: () => <LightingPhysicsPanel />
  },
  {
    id: "cinematics",
    label: "Cinemáticas Encadenadas y Grabación WebM",
    shortLabel: "Cinemát.",
    shortcut: "4",
    icon: <Clapperboard className="h-3.5 w-3.5" />,
    render: () => <CinematicChainPanel />
  },
  {
    id: "dialogue",
    label: "Diálogos Híbridos (Visual / DSL / JSON)",
    shortLabel: "Diálogos",
    shortcut: "5",
    icon: <MessageSquare className="h-3.5 w-3.5" />,
    render: () => <DialogueHybridPanel />
  },
  {
    id: "gameplay",
    label: "Misiones, Eventos, FSM e IA Neuronal",
    shortLabel: "Lógica/IA",
    shortcut: "6",
    icon: <BrainCircuit className="h-3.5 w-3.5" />,
    render: () => <GameplayAiPanel />
  }
];

export function getPanelDescriptor(id: StudioTab): StudioPanelDescriptor {
  return STUDIO_PANEL_REGISTRY.find((p) => p.id === id) ?? STUDIO_PANEL_REGISTRY[0];
}
