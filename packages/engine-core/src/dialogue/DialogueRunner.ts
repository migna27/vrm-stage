import type {
  ConditionExpr,
  DialogueChoice,
  DialogueGraph,
  DialogueNode,
  VariableMutation
} from "@vrmstage/project-schema";
import type { DialogueDisplayState } from "../EventBus.js";

export interface DialogueActionHandler {
  onDisplay: (state: DialogueDisplayState) => void;
  onCamera: (node: Extract<DialogueNode, { type: "camera" }>) => void;
  onAnim: (node: Extract<DialogueNode, { type: "anim" }>) => void;
  onEffect: (node: Extract<DialogueNode, { type: "effect" }>) => void;
  onPlayCinematic: (cinematicId: string, onDone: () => void) => void;
  onSwitchMode: (node: Extract<DialogueNode, { type: "switch_mode" }>) => void;
  onCheckCondition?: (condition: ConditionExpr) => boolean;
  onMutateVariable?: (mutation: VariableMutation) => void;
  onQuestAction?: (node: Extract<DialogueNode, { type: "quest" }>) => void;
  onItemAction?: (node: Extract<DialogueNode, { type: "item" }>) => void;
  onAudio?: (node: Extract<DialogueNode, { type: "audio" }>) => void;
  onChangeScene?: (node: Extract<DialogueNode, { type: "scene" }>) => void;
  onFormatText?: (text: string) => string;
  onPropState?: (node: Extract<DialogueNode, { type: "prop_state" }>) => void;
  onPlayVoice?: (assetId: string | undefined, speakerId?: string) => boolean;
  onStartBattle?: (encounterId: string, onDone: () => void) => void;
  onEnd?: (dialogueId?: string) => void;
}

export interface BacklogEntry {
  speakerName: string;
  text: string;
}

/**
 * Deterministic visual novel dialogue graph runner.
 */
export class DialogueRunner {
  private graph: DialogueGraph | null = null;
  private index = -1;
  private active = false;
  private waitingForChoice = false;
  private waitingForCinematic = false;
  private waitingForBattle = false;
  private backlog: BacklogEntry[] = [];
  private handler: DialogueActionHandler;

  constructor(handler: DialogueActionHandler) {
    this.handler = handler;
  }

  private format(text: string): string {
    return this.handler.onFormatText ? this.handler.onFormatText(text) : text;
  }

  getBacklog(): BacklogEntry[] {
    return [...this.backlog];
  }

  isActive(): boolean {
    return this.active;
  }

  getPosition(): { dialogueId?: string; nodeIndex: number } {
    return {
      dialogueId: this.graph?.id,
      nodeIndex: Math.max(0, this.index)
    };
  }

  startAtIndex(graph: DialogueGraph, nodeIndex: number): void {
    this.graph = graph;
    this.active = true;
    this.waitingForChoice = false;
    this.waitingForCinematic = false;
    this.waitingForBattle = false;
    this.backlog = [];
    const clamped = Math.max(0, Math.min(Math.max(0, graph.nodes.length - 1), nodeIndex));
    this.index = clamped - 1;
    this.next();
  }

  start(graph: DialogueGraph, startNodeId?: string): void {
    this.graph = graph;
    this.active = true;
    this.waitingForChoice = false;
    this.waitingForCinematic = false;
    this.waitingForBattle = false;
    this.backlog = [];

    if (startNodeId) {
      const idx = graph.nodes.findIndex((n) => n.id === startNodeId);
      this.index = idx >= 0 ? idx - 1 : -1;
    } else {
      this.index = -1;
    }
    this.next();
  }

  stop(): void {
    this.active = false;
    this.waitingForChoice = false;
    this.waitingForCinematic = false;
    this.waitingForBattle = false;
    this.handler.onPlayVoice?.(undefined);
    this.handler.onDisplay({
      active: false,
      speakerName: "",
      text: "",
      choices: []
    });
  }

  next(): void {
    if (
      !this.active ||
      !this.graph ||
      this.waitingForChoice ||
      this.waitingForCinematic ||
      this.waitingForBattle
    ) {
      return;
    }

    let guard = 0;
    while (guard++ < 64) {
      this.index++;
      if (this.index >= this.graph.nodes.length) {
        const finishedId = this.graph.id;
        this.active = false;
        this.handler.onPlayVoice?.(undefined);
        this.handler.onDisplay({ active: false, speakerName: "", text: "", choices: [] });
        this.handler.onEnd?.(finishedId);
        return;
      }

      const node = this.graph.nodes[this.index];
      switch (node.type) {
        case "say": {
          const speakerName = this.format(node.speakerName);
          const text = this.format(node.text);
          this.backlog.push({ speakerName, text });
          if (node.speakerId && (node.animation || node.expression)) {
            this.handler.onAnim({
              id: `${node.id}_auto_anim`,
              type: "anim",
              characterId: node.speakerId,
              animation: node.animation ?? "talk",
              expression: node.expression
            });
          }
          if (node.cameraPreset) {
            this.handler.onCamera({
              id: `${node.id}_auto_cam`,
              type: "camera",
              shot: { preset: node.cameraPreset, targetCharacterId: node.speakerId },
              durationSec: 0.75,
              easing: "easeInOut"
            });
          }
          const hasVoiceClip = Boolean(this.handler.onPlayVoice?.(node.voiceAssetId, node.speakerId));
          this.handler.onDisplay({
            active: true,
            speakerName,
            speakerId: node.speakerId,
            text,
            choices: [],
            hasVoiceClip
          });
          return;
        }

        case "choice": {
          const visibleChoices = node.choices.filter((ch) => {
            if (!ch.condition || !this.handler.onCheckCondition) return true;
            return this.handler.onCheckCondition(ch.condition);
          });
          if (visibleChoices.length === 0) {
            break;
          }
          this.waitingForChoice = true;
          this.handler.onPlayVoice?.(undefined);
          this.handler.onDisplay({
            active: true,
            speakerName: "",
            text: this.format(node.prompt ?? "Elige una opción:"),
            choices: visibleChoices.map((ch) => ({ ...ch, label: this.format(ch.label) }))
          });
          return;
        }

        case "camera":
          this.handler.onCamera(node);
          break;

        case "anim":
          this.handler.onAnim(node);
          break;

        case "effect":
          this.handler.onEffect(node);
          break;

        case "set_var":
          this.handler.onMutateVariable?.({
            variable: node.variable,
            op: node.op,
            value: node.value
          });
          break;

        case "branch": {
          const pass = this.handler.onCheckCondition
            ? this.handler.onCheckCondition(node.condition)
            : false;
          const destId = pass ? node.trueNodeId : node.falseNodeId;
          if (destId) {
            const targetIdx = this.graph.nodes.findIndex((n) => n.id === destId);
            if (targetIdx >= 0) {
              this.index = targetIdx - 1;
            }
          }
          break;
        }

        case "quest":
          this.handler.onQuestAction?.(node);
          break;

        case "item":
          this.handler.onItemAction?.(node);
          break;

        case "audio":
          this.handler.onAudio?.(node);
          break;

        case "prop_state":
          this.handler.onPropState?.(node);
          break;

        case "scene":
          this.active = false;
          this.waitingForChoice = false;
          this.waitingForCinematic = false;
          this.waitingForBattle = false;
          this.handler.onPlayVoice?.(undefined);
          this.handler.onDisplay({ active: false, speakerName: "", text: "", choices: [] });
          this.handler.onChangeScene?.(node);
          return;

        case "battle":
          if (!this.handler.onStartBattle) {
            break;
          }
          this.waitingForBattle = true;
          this.handler.onPlayVoice?.(undefined);
          this.handler.onDisplay({ active: false, speakerName: "", text: "", choices: [] });
          this.handler.onStartBattle(node.encounterId, () => {
            this.waitingForBattle = false;
            if (this.active) this.next();
          });
          return;

        case "switch_mode":
          this.handler.onSwitchMode(node);
          if (node.mode === "third_person") {
            this.active = false;
            this.handler.onPlayVoice?.(undefined);
            this.handler.onDisplay({ active: false, speakerName: "", text: "", choices: [] });
            return;
          }
          break;

        case "play_cinematic":
          this.waitingForCinematic = true;
          this.handler.onPlayVoice?.(undefined);
          this.handler.onDisplay({ active: false, speakerName: "", text: "", choices: [] });
          this.handler.onPlayCinematic(node.cinematicId, () => {
            this.waitingForCinematic = false;
            if (this.active) this.next();
          });
          return;

        case "jump": {
          const targetIdx = this.graph.nodes.findIndex((n) => n.id === node.targetNodeId);
          if (targetIdx >= 0) {
            this.index = targetIdx - 1;
          }
          break;
        }
      }
    }
  }

  choose(choice: DialogueChoice): void {
    if (
      !this.active ||
      !this.graph ||
      !this.waitingForChoice ||
      this.waitingForCinematic ||
      this.waitingForBattle
    ) {
      return;
    }
    this.waitingForChoice = false;

    if (choice.setVars) {
      for (const mut of choice.setVars) {
        this.handler.onMutateVariable?.(mut);
      }
    }

    if (choice.switchMode) {
      this.handler.onSwitchMode({
        id: `${choice.id}_mode`,
        type: "switch_mode",
        mode: choice.switchMode
      });
      if (choice.switchMode === "third_person") {
        this.stop();
        return;
      }
    }

    if (choice.targetCinematicId) {
      this.waitingForCinematic = true;
      this.handler.onDisplay({ active: false, speakerName: "", text: "", choices: [] });
      this.handler.onPlayCinematic(choice.targetCinematicId, () => {
        this.waitingForCinematic = false;
        if (this.active) this.next();
      });
      return;
    }

    if (choice.targetNodeId) {
      const idx = this.graph.nodes.findIndex((n) => n.id === choice.targetNodeId);
      if (idx >= 0) {
        this.index = idx - 1;
      }
    }

    this.next();
  }
}
