import React, { useRef, useState } from "react";
import {
  Activity,
  Backpack,
  BrainCircuit,
  CheckCircle2,
  Cpu,
  Crosshair,
  Lock,
  MapPin,
  Play,
  Plus,
  RotateCcw,
  ScrollText,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  Upload,
  Zap
} from "lucide-react";
import {
  createDefaultBattleEncounter,
  createDefaultNeuralBehavior,
  createFsmFromPreset,
  FSM_PRESET_META,
  NEURAL_PRESET_META,
  type ConditionOp,
  type FsmBehaviorKind,
  type FsmPresetId,
  type GameAction,
  type GameEventTrigger,
  type GameVariableValue,
  type ItemKind,
  type LightingPresetId,
  type PropStateMode,
  type SceneTriggerKind,
  type TinyMlpPresetId
} from "@vrmstage/project-schema";
import { PROCEDURAL_ANIM_LIST } from "@vrmstage/engine-core";
import { useProjectStore } from "../store/useProjectStore";
import { useEngine } from "../context/EngineContext";
import { PlatformBridge } from "../platform/PlatformBridge";
import {
  StudioBadge,
  StudioCard,
  StudioSectionTitle,
  StudioSegmentedControl,
  StudioSlider
} from "./ui/StudioPrimitives";
import { VisualNodeGraph } from "./VisualNodeGraph";

function parseInputScalar(raw: string): GameVariableValue {
  if (raw === "true") return true;
  if (raw === "false") return false;
  if (/^-?\d+(\.\d+)?$/.test(raw.trim())) return Number(raw.trim());
  return raw;
}

const PYTORCH_EXPORT_SNIPPET = `import torch, torch.nn as nn

class NpcBrain(nn.Module):
    def __init__(self):
        super().__init__()
        # 6 entradas: [distNorm, speedNorm, isNight, waveSin, affinityNorm, energyCos]
        self.net = nn.Sequential(nn.Linear(6, 16), nn.Tanh(), nn.Linear(16, 4))
        # 4 salidas: [idle, approach, wave, flee]
    def forward(self, x):
        return self.net(x)

model = NpcBrain().eval()
dummy = torch.zeros(1, 6)
torch.onnx.export(model, dummy, "npc_brain.onnx", input_names=["input"], output_names=["logits"])`;

export const GameplayAiPanel: React.FC = () => {
  const {
    runtimeVars,
    runtimeQuests,
    runtimeInventory,
    runtimeEquipped,
    fsmStates,
    neuralTelemetry,
    toggleAiSimulation,
    resetGameplayState,
    triggerEvent,
    useInventoryItem,
    toggleEquipItem,
    startBattle,
    focusSelected,
    forceFsmState
  } = useEngine();

  const {
    project,
    selectedCharacterId,
    selectedTriggerId,
    aiSimulationActive,
    setProjectVariable,
    removeProjectVariable,
    addQuest,
    updateQuest,
    removeQuest,
    addEventRule,
    updateEventRule,
    removeEventRule,
    addSceneTrigger,
    updateSceneTrigger,
    removeSceneTrigger,
    setSelectedTriggerId,
    setGizmoTargetKind,
    addItem,
    updateItem,
    removeItem,
    setStartingInventoryItem,
    toggleStartingEquippedItem,
    addBattleEncounter,
    updateBattleEncounter,
    removeBattleEncounter,
    upsertStateMachine,
    upsertNeuralBehavior,
    addAsset,
    setStatusMessage
  } = useProjectStore();

  const [subTab, setSubTab] = useState<"quests" | "rpg" | "events" | "ai">("quests");
  const [newVarName, setNewVarName] = useState("");
  const [newVarVal, setNewVarVal] = useState("0");
  const [newQuestTitle, setNewQuestTitle] = useState("");
  const [newItemName, setNewItemName] = useState("");
  const [newItemKind, setNewItemKind] = useState<ItemKind>("consumable");
  const [newObjText, setNewObjText] = useState<Record<string, string>>({});
  const [showPytorchTip, setShowPytorchTip] = useState(false);
  const onnxInputRef = useRef<HTMLInputElement>(null);

  const activeScene = project.scenes.find((s) => s.id === project.activeSceneId) ?? project.scenes[0];
  const characters = activeScene?.characters ?? [];
  const triggers = activeScene?.triggers ?? [];
  const sceneProps = activeScene?.props ?? [];
  const items = project.items ?? [];
  const startingInventory = project.startingInventory ?? {};
  const startingEquipped = project.startingEquippedItems ?? [];
  const battles = project.battles ?? [];
  const targetCharId =
    characters.find((c) => c.id === selectedCharacterId)?.id ?? characters[0]?.id ?? "sora";

  const variables = project.variables ?? {};
  const quests = project.quests ?? [];
  const events = project.events ?? [];
  const stateMachines = project.stateMachines ?? [];
  const neuralBehaviors = project.neuralBehaviors ?? [];
  const onnxAssets = project.assets.filter((a) => a.kind === "onnx");

  const activeFsm = stateMachines.find((m) => m.characterId === targetCharId);
  const activeNn = neuralBehaviors.find((n) => n.characterId === targetCharId);
  const liveFsmState = fsmStates[targetCharId];
  const liveTelemetry = activeNn ? neuralTelemetry[activeNn.id] : undefined;

  const handleResetPositions = () => {
    resetGameplayState();
  };

  const handleApplyFsmPreset = (preset: Exclude<FsmPresetId, "custom">) => {
    let nnId = activeNn?.id;
    if (preset === "neural_hybrid" && !activeNn) {
      const nn = createDefaultNeuralBehavior(targetCharId, "curious_companion");
      upsertNeuralBehavior(nn);
      nnId = nn.id;
    }
    const fsm = createFsmFromPreset(preset, targetCharId, nnId);
    upsertStateMachine(fsm);
    if (!aiSimulationActive) {
      toggleAiSimulation();
    }
    setStatusMessage(`FSM '${fsm.name}' aplicada a ${targetCharId}.`);
  };

  const ensureNeuralConfig = () => {
    if (activeNn) return activeNn;
    const created = createDefaultNeuralBehavior(targetCharId, "curious_companion");
    upsertNeuralBehavior(created);
    return created;
  };

  const handleUploadOnnx = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const entry = PlatformBridge.fileToAssetEntry(file, "onnx");
    addAsset(entry, file);
    const base = ensureNeuralConfig();
    upsertNeuralBehavior({
      ...base,
      enabled: true,
      backend: "onnx_asset",
      onnxAssetId: entry.id,
      name: `ONNX: ${file.name.replace(/\.onnx$/i, "")}`
    });
    setStatusMessage(`Red neuronal ONNX cargada: ${file.name}`);
    e.target.value = "";
  };

  return (
    <div className="flex h-full flex-col gap-3 p-3">
      {/* Sub-navigation */}
      <StudioSegmentedControl
        value={subTab}
        onChange={setSubTab}
        options={[
          { id: "quests", label: "Misiones", icon: <ScrollText className="h-3.5 w-3.5" /> },
          { id: "rpg", label: "RPG", icon: <Backpack className="h-3.5 w-3.5" /> },
          { id: "events", label: "Eventos", icon: <Zap className="h-3.5 w-3.5" /> },
          { id: "ai", label: "FSM/IA", icon: <BrainCircuit className="h-3.5 w-3.5" /> }
        ]}
      />

      {/* SUBTAB 1: QUESTS & VARIABLES */}
      {subTab === "quests" && (
        <div className="flex-1 space-y-3 overflow-y-auto pr-0.5">
          {/* Variables */}
          <StudioCard className="text-[11px]">
            <StudioSectionTitle
              title="Variables del Juego"
              accent="sky"
              right={<span className="text-[10px] text-slate-400">Inicial / Vivo</span>}
            />

            <div className="space-y-1.5">
              {Object.entries(variables).map(([key, val]) => (
                <div key={key} className="flex items-center gap-1.5 rounded-lg bg-slate-950/70 px-2 py-1.5">
                  <span className="flex-1 truncate font-mono text-sky-200">{key}</span>
                  <input
                    className="w-20 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-100"
                    value={String(val)}
                    onChange={(e) => setProjectVariable(key, parseInputScalar(e.target.value))}
                  />
                  {key in runtimeVars && (
                    <span
                      className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300"
                      title="Valor actual en tiempo de ejecución"
                    >
                      {String(runtimeVars[key])}
                    </span>
                  )}
                  <button
                    className="text-slate-500 hover:text-rose-400"
                    onClick={() => removeProjectVariable(key)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex gap-1.5 pt-1">
              <input
                className="studio-input flex-1 font-mono"
                placeholder="nombre_var"
                value={newVarName}
                onChange={(e) => setNewVarName(e.target.value)}
              />
              <input
                className="studio-input w-20 font-mono"
                placeholder="valor"
                value={newVarVal}
                onChange={(e) => setNewVarVal(e.target.value)}
              />
              <button
                className="studio-btn shrink-0"
                onClick={() => {
                  const key = newVarName.trim().replace(/\s+/g, "_");
                  if (!key) return;
                  setProjectVariable(key, parseInputScalar(newVarVal));
                  setNewVarName("");
                  setNewVarVal("0");
                }}
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </StudioCard>

          {/* Quests */}
          <StudioCard className="text-[11px]">
            <StudioSectionTitle title={`Misiones (${quests.length})`} accent="amber" />

            {quests.map((q) => {
              const liveQ = runtimeQuests.find((rq) => rq.id === q.id);
              const displayStatus = liveQ?.status ?? q.status;
              return (
                <div
                  key={q.id}
                  className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/70 p-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      className="flex-1 bg-transparent text-xs font-semibold text-slate-100 outline-none"
                      value={q.title}
                      onChange={(e) => updateQuest(q.id, (prev) => ({ ...prev, title: e.target.value }))}
                    />
                    <StudioBadge
                      tone={
                        displayStatus === "completed"
                          ? "emerald"
                          : displayStatus === "active"
                            ? "amber"
                            : "slate"
                      }
                      className="uppercase"
                    >
                      {displayStatus}
                    </StudioBadge>
                    <button
                      className="text-slate-500 hover:text-rose-400"
                      onClick={() => removeQuest(q.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <label className="flex cursor-pointer items-center justify-between text-[10px] text-slate-400">
                    <span>Iniciar automáticamente al jugar</span>
                    <input
                      type="checkbox"
                      checked={Boolean(q.autoStart)}
                      onChange={(e) =>
                        updateQuest(q.id, (prev) => ({ ...prev, autoStart: e.target.checked }))
                      }
                      className="accent-amber-400"
                    />
                  </label>

                  <div className="space-y-1">
                    {q.objectives.map((obj) => {
                      const liveObj = liveQ?.objectives.find((o) => o.id === obj.id);
                      const done = liveObj?.completed ?? obj.completed;
                      return (
                        <div key={obj.id} className="flex items-center gap-1.5 rounded bg-slate-900/90 px-2 py-1">
                          <CheckCircle2
                            className={`h-3.5 w-3.5 shrink-0 ${done ? "text-emerald-400" : "text-slate-600"}`}
                          />
                          <div className="min-w-0 flex-1">
                            <div className={`truncate ${done ? "text-emerald-300 line-through" : "text-slate-200"}`}>
                              {obj.label}
                            </div>
                            {obj.bindVariable && (
                              <div className="font-mono text-[9px] text-slate-500">
                                Auto: {obj.bindVariable} {obj.bindOp} {String(obj.bindValue)}
                              </div>
                            )}
                          </div>
                          <button
                            className="text-slate-600 hover:text-rose-400"
                            onClick={() =>
                              updateQuest(q.id, (prev) => ({
                                ...prev,
                                objectives: prev.objectives.filter((o) => o.id !== obj.id)
                              }))
                            }
                          >
                            ×
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex gap-1">
                    <input
                      className="studio-input flex-1 py-1 text-[10px]"
                      placeholder="Nuevo objetivo..."
                      value={newObjText[q.id] ?? ""}
                      onChange={(e) => setNewObjText((prev) => ({ ...prev, [q.id]: e.target.value }))}
                    />
                    <button
                      className="studio-btn py-1 text-[10px]"
                      onClick={() => {
                        const label = (newObjText[q.id] ?? "").trim();
                        if (!label) return;
                        updateQuest(q.id, (prev) => ({
                          ...prev,
                          objectives: [
                            ...prev.objectives,
                            { id: `obj_${Date.now().toString(36)}`, label, completed: false }
                          ]
                        }));
                        setNewObjText((prev) => ({ ...prev, [q.id]: "" }));
                      }}
                    >
                      + Obj
                    </button>
                  </div>
                </div>
              );
            })}

            <div className="flex gap-1.5 pt-1">
              <input
                className="studio-input flex-1"
                placeholder="Título de nueva misión..."
                value={newQuestTitle}
                onChange={(e) => setNewQuestTitle(e.target.value)}
              />
              <button
                className="studio-btn-primary shrink-0"
                onClick={() => {
                  const title = newQuestTitle.trim();
                  if (!title) return;
                  addQuest({
                    id: `quest_${Date.now().toString(36)}`,
                    title,
                    description: "",
                    status: "active",
                    autoStart: true,
                    objectives: [{ id: `obj_${Date.now().toString(36)}`, label: "Completar objetivo", completed: false }]
                  });
                  setNewQuestTitle("");
                }}
              >
                <Plus className="h-3.5 w-3.5" /> Misión
              </button>
            </div>
          </StudioCard>
        </div>
      )}

      {/* SUBTAB 2: RPG (TRIGGERS 3D & ITEMS / INVENTORY) */}
      {subTab === "rpg" && (
        <div className="flex-1 space-y-3 overflow-y-auto pr-0.5 text-[11px]">
          {/* Scene Triggers 3D */}
          <StudioCard>
            <StudioSectionTitle
              icon={<MapPin className="h-3.5 w-3.5" />}
              title={`Triggers / Zonas 3D (${triggers.length})`}
              accent="emerald"
              right={
                <button
                  type="button"
                  onClick={() => addSceneTrigger()}
                  className="studio-btn py-0.5 px-2 text-[10px]"
                >
                  <Plus className="h-3 w-3 text-emerald-400" /> Zona
                </button>
              }
            />

            {triggers.length === 0 ? (
              <p className="text-[10px] text-slate-500">
                Sin zonas interactivas en esta escena. Añade un trigger para hablar con NPCs, recoger objetos o cambiar de escena.
              </p>
            ) : (
              <div className="space-y-2">
                {triggers.map((tr) => {
                  const firstAct = tr.actions[0];
                  const isSel = selectedTriggerId === tr.id;
                  return (
                    <div
                      key={tr.id}
                      className={`space-y-1.5 rounded-lg border p-2 ${
                        isSel
                          ? "border-emerald-400/60 bg-emerald-950/20"
                          : "border-slate-800 bg-slate-950/70"
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={tr.enabled}
                          onChange={(e) =>
                            updateSceneTrigger(tr.id, (prev) => ({
                              ...prev,
                              enabled: e.target.checked
                            }))
                          }
                          className="accent-emerald-400"
                        />
                        <input
                          className="min-w-0 flex-1 bg-transparent text-[11px] font-semibold text-slate-100 outline-none"
                          value={tr.name}
                          onChange={(e) =>
                            updateSceneTrigger(tr.id, (prev) => ({ ...prev, name: e.target.value }))
                          }
                        />
                        <button
                          type="button"
                          title="Seleccionar y enfocar en 3D"
                          onClick={() => {
                            setSelectedTriggerId(tr.id);
                            setGizmoTargetKind("trigger");
                            setTimeout(focusSelected, 10);
                          }}
                          className="cursor-pointer rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-emerald-300"
                        >
                          <Crosshair className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          title="Eliminar trigger"
                          onClick={() => removeSceneTrigger(tr.id)}
                          className="cursor-pointer rounded p-1 text-slate-500 hover:text-rose-400"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                        <select
                          className="studio-input"
                          value={tr.kind}
                          onChange={(e) =>
                            updateSceneTrigger(tr.id, (prev) => ({
                              ...prev,
                              kind: e.target.value as SceneTriggerKind
                            }))
                          }
                        >
                          <option value="interact">Interactuar [E]</option>
                          <option value="enter">Al entrar</option>
                        </select>
                        <input
                          type="number"
                          step={0.1}
                          min={0.3}
                          max={12}
                          className="studio-input font-mono"
                          title="Radio de la zona (m)"
                          value={tr.radius}
                          onChange={(e) =>
                            updateSceneTrigger(tr.id, (prev) => ({
                              ...prev,
                              radius: Math.max(0.3, Number(e.target.value) || 0.3)
                            }))
                          }
                        />
                      </div>

                      {tr.kind === "interact" && (
                        <input
                          className="studio-input text-[10px]"
                          placeholder="Etiqueta [E], ej: Hablar con NPC"
                          value={tr.promptLabel ?? ""}
                          onChange={(e) =>
                            updateSceneTrigger(tr.id, (prev) => ({
                              ...prev,
                              promptLabel: e.target.value
                            }))
                          }
                        />
                      )}

                      <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                        <label className="flex cursor-pointer items-center gap-1">
                          <input
                            type="checkbox"
                            checked={Boolean(tr.once)}
                            onChange={(e) =>
                              updateSceneTrigger(tr.id, (prev) => ({
                                ...prev,
                                once: e.target.checked
                              }))
                            }
                            className="accent-emerald-400"
                          />
                          Solo 1 vez
                        </label>
                        <input
                          type="color"
                          aria-label="Color de la zona"
                          value={tr.color || (tr.kind === "interact" ? "#f59e0b" : "#10b981")}
                          onChange={(e) =>
                            updateSceneTrigger(tr.id, (prev) => ({ ...prev, color: e.target.value }))
                          }
                          className="h-4 w-7 cursor-pointer rounded border border-slate-700 bg-transparent"
                        />
                      </div>

                      {/* Conditional Lock / Requirements */}
                      <div className="space-y-1 border-t border-slate-800/80 pt-1.5">
                        <div className="flex items-center justify-between text-[9.5px] text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <Lock className="h-2.5 w-2.5 text-rose-300" />
                            Condiciones (Candado)
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const keyItem = items.find((it) => it.kind === "key");
                              const defaultVar = keyItem
                                ? `item:${keyItem.id}`
                                : Object.keys(variables)[0] ?? "nivel";
                              updateSceneTrigger(tr.id, (prev) => ({
                                ...prev,
                                conditions: [
                                  ...(prev.conditions ?? []),
                                  { variable: defaultVar, op: ">=", value: 1 }
                                ]
                              }));
                            }}
                            className="cursor-pointer rounded border border-dashed border-slate-700 px-1.5 py-0.5 text-[9px] text-slate-300 hover:border-rose-400/50 hover:text-rose-200"
                          >
                            + Condición
                          </button>
                        </div>

                        {(tr.conditions ?? []).length > 0 && (
                          <div className="space-y-1">
                            {(tr.conditions ?? []).map((cond, cIdx) => (
                              <div
                                key={`${tr.id}_cond_${cIdx}`}
                                className="grid grid-cols-[1fr_46px_52px_18px] items-center gap-1"
                              >
                                <input
                                  className="studio-input font-mono text-[9.5px]"
                                  list={`trig-vars-${tr.id}`}
                                  value={cond.variable}
                                  placeholder="var o item:id"
                                  onChange={(e) =>
                                    updateSceneTrigger(tr.id, (prev) => ({
                                      ...prev,
                                      conditions: (prev.conditions ?? []).map((c, i) =>
                                        i === cIdx ? { ...c, variable: e.target.value } : c
                                      )
                                    }))
                                  }
                                />
                                <select
                                  className="studio-input font-mono text-[9.5px]"
                                  value={cond.op}
                                  onChange={(e) =>
                                    updateSceneTrigger(tr.id, (prev) => ({
                                      ...prev,
                                      conditions: (prev.conditions ?? []).map((c, i) =>
                                        i === cIdx ? { ...c, op: e.target.value as ConditionOp } : c
                                      )
                                    }))
                                  }
                                >
                                  <option value=">=">&gt;=</option>
                                  <option value="==">==</option>
                                  <option value="!=">!=</option>
                                  <option value=">">&gt;</option>
                                  <option value="<=">&lt;=</option>
                                  <option value="<">&lt;</option>
                                </select>
                                <input
                                  className="studio-input font-mono text-[9.5px]"
                                  value={String(cond.value)}
                                  onChange={(e) =>
                                    updateSceneTrigger(tr.id, (prev) => ({
                                      ...prev,
                                      conditions: (prev.conditions ?? []).map((c, i) =>
                                        i === cIdx
                                          ? { ...c, value: parseInputScalar(e.target.value) }
                                          : c
                                      )
                                    }))
                                  }
                                />
                                <button
                                  type="button"
                                  title="Quitar condición"
                                  onClick={() =>
                                    updateSceneTrigger(tr.id, (prev) => ({
                                      ...prev,
                                      conditions: (prev.conditions ?? []).filter((_, i) => i !== cIdx)
                                    }))
                                  }
                                  className="cursor-pointer text-center text-slate-500 hover:text-rose-400"
                                >
                                  ×
                                </button>
                              </div>
                            ))}
                            <datalist id={`trig-vars-${tr.id}`}>
                              {Object.keys(variables).map((v) => (
                                <option key={v} value={v} />
                              ))}
                              {items.map((it) => (
                                <option key={`item:${it.id}`} value={`item:${it.id}`}>
                                  {it.name}
                                </option>
                              ))}
                            </datalist>
                            <input
                              className="studio-input text-[9.5px]"
                              placeholder="Mensaje si está bloqueado (usa {var} o {item:id})"
                              value={tr.lockedMessage ?? ""}
                              onChange={(e) =>
                                updateSceneTrigger(tr.id, (prev) => ({
                                  ...prev,
                                  lockedMessage: e.target.value
                                }))
                              }
                            />
                          </div>
                        )}
                      </div>

                      <div className="space-y-1 border-t border-slate-800/80 pt-1.5">
                        <label className="block space-y-0.5 text-[9.5px] text-slate-400">
                          <span>Prop 3D vinculado</span>
                          <select
                            className="studio-input text-[10px]"
                            value={tr.linkedPropId ?? ""}
                            onChange={(e) => {
                              const nextPropId = e.target.value || undefined;
                              const linked = nextPropId
                                ? sceneProps.find((p) => p.id === nextPropId)
                                : undefined;
                              updateSceneTrigger(tr.id, (prev) => ({
                                ...prev,
                                linkedPropId: nextPropId,
                                ...(linked
                                  ? {
                                      position: [
                                        linked.position[0],
                                        linked.position[1],
                                        linked.position[2]
                                      ] as [number, number, number]
                                    }
                                  : {})
                              }));
                            }}
                          >
                            <option value="">(Sin prop vinculado)</option>
                            {sceneProps.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                          </select>
                        </label>

                        <select
                          className="studio-input text-[10px]"
                          value={firstAct?.type ?? "notify"}
                          onChange={(e) => {
                            const type = e.target.value as GameAction["type"];
                            let nextAction: GameAction;
                            if (type === "start_dialogue") {
                              nextAction = {
                                type,
                                dialogueId: project.dialogues[0]?.id ?? "main_story"
                              };
                            } else if (type === "give_item") {
                              nextAction = {
                                type,
                                itemId: items[0]?.id ?? "pocion_vida",
                                quantity: 1
                              };
                            } else if (type === "remove_item") {
                              nextAction = {
                                type,
                                itemId: items[0]?.id ?? "pocion_vida",
                                quantity: 1
                              };
                            } else if (type === "set_prop_state") {
                              nextAction = {
                                type,
                                propId: tr.linkedPropId ?? sceneProps[0]?.id ?? "",
                                state: "open"
                              };
                            } else if (type === "quick_save") {
                              nextAction = {
                                type,
                                slotId: "slot_1"
                              };
                            } else if (type === "start_battle") {
                              nextAction = {
                                type,
                                encounterId: battles[0]?.id ?? ""
                              };
                            } else if (type === "change_scene") {
                              nextAction = {
                                type,
                                sceneId: project.scenes[0]?.id ?? "scene_main",
                                fade: "fade_black"
                              };
                            } else if (type === "complete_objective") {
                              const q = quests[0];
                              nextAction = {
                                type,
                                questId: q?.id ?? "quest_inicio",
                                objectiveId: q?.objectives[0]?.id ?? "obj_1"
                              };
                            } else if (type === "play_cinematic") {
                              nextAction = {
                                type,
                                cinematicId: project.cinematics[0]?.id ?? ""
                              };
                            } else if (type === "set_var") {
                              nextAction = {
                                type,
                                variable: Object.keys(variables)[0] ?? "oro",
                                op: "add",
                                value: 10
                              };
                            } else {
                              nextAction = { type: "notify", message: "¡Trigger activado!" };
                            }
                            updateSceneTrigger(tr.id, (prev) => ({
                              ...prev,
                              actions: [nextAction, ...prev.actions.slice(1)]
                            }));
                          }}
                        >
                          <option value="start_dialogue">Iniciar Diálogo</option>
                          <option value="start_battle">Iniciar Combate RPG</option>
                          <option value="set_prop_state">Cambiar Estado de Prop 3D</option>
                          <option value="quick_save">Guardado Rápido (Ranura)</option>
                          <option value="give_item">Dar Ítem RPG</option>
                          <option value="remove_item">Quitar Ítem RPG</option>
                          <option value="change_scene">Cambiar Escena</option>
                          <option value="complete_objective">Completar Objetivo</option>
                          <option value="set_var">Modificar Variable</option>
                          <option value="play_cinematic">Reproducir Cinemática</option>
                          <option value="notify">Mostrar Notificación</option>
                        </select>

                        {firstAct?.type === "set_prop_state" && (
                          <div className="grid grid-cols-[1fr_92px] gap-1">
                            <select
                              className="studio-input text-[10px]"
                              value={firstAct.propId}
                              onChange={(e) =>
                                updateSceneTrigger(tr.id, (prev) => ({
                                  ...prev,
                                  actions: [
                                    { ...firstAct, propId: e.target.value },
                                    ...prev.actions.slice(1)
                                  ]
                                }))
                              }
                            >
                              <option value="">(Elegir prop)</option>
                              {sceneProps.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                            </select>
                            <select
                              className="studio-input text-[10px]"
                              value={firstAct.state}
                              onChange={(e) =>
                                updateSceneTrigger(tr.id, (prev) => ({
                                  ...prev,
                                  actions: [
                                    { ...firstAct, state: e.target.value as PropStateMode },
                                    ...prev.actions.slice(1)
                                  ]
                                }))
                              }
                            >
                              <option value="default">Normal</option>
                              <option value="open">Abierto</option>
                              <option value="activated">Activado</option>
                              <option value="hidden">Oculto</option>
                            </select>
                          </div>
                        )}
                        {firstAct?.type === "quick_save" && (
                          <select
                            className="studio-input text-[10px]"
                            value={firstAct.slotId ?? "slot_1"}
                            onChange={(e) =>
                              updateSceneTrigger(tr.id, (prev) => ({
                                ...prev,
                                actions: [
                                  { type: "quick_save", slotId: e.target.value },
                                  ...prev.actions.slice(1)
                                ]
                              }))
                            }
                          >
                            <option value="slot_1">Ranura 1</option>
                            <option value="slot_2">Ranura 2</option>
                            <option value="slot_3">Ranura 3</option>
                            <option value="slot_4">Ranura 4</option>
                          </select>
                        )}
                        {firstAct?.type === "start_dialogue" && (
                          <select
                            className="studio-input text-[10px]"
                            value={firstAct.dialogueId}
                            onChange={(e) =>
                              updateSceneTrigger(tr.id, (prev) => ({
                                ...prev,
                                actions: [
                                  { ...firstAct, dialogueId: e.target.value },
                                  ...prev.actions.slice(1)
                                ]
                              }))
                            }
                          >
                            {project.dialogues.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.name} ({d.id})
                              </option>
                            ))}
                          </select>
                        )}
                        {firstAct?.type === "start_battle" && (
                          <select
                            className="studio-input text-[10px]"
                            value={firstAct.encounterId}
                            onChange={(e) =>
                              updateSceneTrigger(tr.id, (prev) => ({
                                ...prev,
                                actions: [
                                  { type: "start_battle", encounterId: e.target.value },
                                  ...prev.actions.slice(1)
                                ]
                              }))
                            }
                          >
                            <option value="">(Elegir encuentro)</option>
                            {battles.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.name} ({b.id})
                              </option>
                            ))}
                          </select>
                        )}
                        {(firstAct?.type === "give_item" || firstAct?.type === "remove_item") && (
                          <div className="grid grid-cols-[1fr_60px] gap-1">
                            <input
                              className="studio-input font-mono text-[10px]"
                              list={`items-dl-${tr.id}`}
                              value={firstAct.itemId}
                              onChange={(e) =>
                                updateSceneTrigger(tr.id, (prev) => ({
                                  ...prev,
                                  actions: [
                                    { ...firstAct, itemId: e.target.value },
                                    ...prev.actions.slice(1)
                                  ]
                                }))
                              }
                            />
                            <datalist id={`items-dl-${tr.id}`}>
                              {items.map((it) => (
                                <option key={it.id} value={it.id}>
                                  {it.name}
                                </option>
                              ))}
                            </datalist>
                            <input
                              type="number"
                              min={1}
                              className="studio-input font-mono text-[10px]"
                              value={firstAct.quantity ?? 1}
                              onChange={(e) =>
                                updateSceneTrigger(tr.id, (prev) => ({
                                  ...prev,
                                  actions: [
                                    { ...firstAct, quantity: Math.max(1, Number(e.target.value) || 1) },
                                    ...prev.actions.slice(1)
                                  ]
                                }))
                              }
                            />
                          </div>
                        )}
                        {firstAct?.type === "change_scene" && (
                          <select
                            className="studio-input text-[10px]"
                            value={firstAct.sceneId}
                            onChange={(e) =>
                              updateSceneTrigger(tr.id, (prev) => ({
                                ...prev,
                                actions: [
                                  { ...firstAct, sceneId: e.target.value },
                                  ...prev.actions.slice(1)
                                ]
                              }))
                            }
                          >
                            {project.scenes.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name} ({s.id})
                              </option>
                            ))}
                          </select>
                        )}
                        {firstAct?.type === "notify" && (
                          <input
                            className="studio-input text-[10px]"
                            value={firstAct.message}
                            onChange={(e) =>
                              updateSceneTrigger(tr.id, (prev) => ({
                                ...prev,
                                actions: [
                                  { type: "notify", message: e.target.value },
                                  ...prev.actions.slice(1)
                                ]
                              }))
                            }
                          />
                        )}
                        {firstAct?.type === "set_var" && (
                          <div className="grid grid-cols-[1fr_54px_60px] gap-1">
                            <input
                              className="studio-input font-mono text-[10px]"
                              value={firstAct.variable}
                              onChange={(e) =>
                                updateSceneTrigger(tr.id, (prev) => ({
                                  ...prev,
                                  actions: [
                                    { ...firstAct, variable: e.target.value },
                                    ...prev.actions.slice(1)
                                  ]
                                }))
                              }
                            />
                            <select
                              className="studio-input font-mono text-[10px]"
                              value={firstAct.op}
                              onChange={(e) =>
                                updateSceneTrigger(tr.id, (prev) => ({
                                  ...prev,
                                  actions: [
                                    { ...firstAct, op: e.target.value as "set" | "add" | "toggle" },
                                    ...prev.actions.slice(1)
                                  ]
                                }))
                              }
                            >
                              <option value="add">+</option>
                              <option value="set">=</option>
                              <option value="toggle">!</option>
                            </select>
                            <input
                              className="studio-input font-mono text-[10px]"
                              value={String(firstAct.value)}
                              onChange={(e) =>
                                updateSceneTrigger(tr.id, (prev) => ({
                                  ...prev,
                                  actions: [
                                    { ...firstAct, value: parseInputScalar(e.target.value) },
                                    ...prev.actions.slice(1)
                                  ]
                                }))
                              }
                            />
                          </div>
                        )}

                        {/* Chained extra actions summary & quick append */}
                        <div className="flex flex-wrap items-center gap-1 pt-1">
                          {tr.actions.slice(1).map((act, idx) => {
                            const label =
                              act.type === "give_item"
                                ? `+Ítem ${act.itemId}`
                                : act.type === "remove_item"
                                  ? `-Ítem ${act.itemId}`
                                  : act.type === "set_var"
                                    ? `${act.variable} ${act.op} ${String(act.value)}`
                                    : act.type === "play_sfx"
                                      ? `SFX: ${act.sfx}`
                                      : act.type === "set_prop_state"
                                        ? `Prop → ${act.state}`
                                        : act.type === "start_battle"
                                          ? `⚔ ${act.encounterId}`
                                          : act.type === "quick_save"
                                            ? `Guardar ${act.slotId ?? "slot_1"}`
                                            : act.type === "complete_objective"
                                              ? `Objetivo`
                                              : act.type === "notify"
                                                ? `Aviso`
                                                : act.type;
                            return (
                              <span
                                key={`${act.type}_${idx}`}
                                className="inline-flex items-center gap-1 rounded border border-slate-700/80 bg-slate-900/90 px-1.5 py-0.5 text-[9px] text-slate-300"
                              >
                                <span className="max-w-[110px] truncate">{label}</span>
                                <button
                                  type="button"
                                  title="Quitar acción encadenada"
                                  onClick={() =>
                                    updateSceneTrigger(tr.id, (prev) => ({
                                      ...prev,
                                      actions: prev.actions.filter((_, i) => i !== idx + 1)
                                    }))
                                  }
                                  className="cursor-pointer text-slate-500 hover:text-rose-400"
                                >
                                  ×
                                </button>
                              </span>
                            );
                          })}
                          <select
                            aria-label="Encadenar acción extra"
                            value=""
                            onChange={(e) => {
                              const kind = e.target.value;
                              if (!kind) return;
                              let extra: GameAction | null = null;
                              if (kind === "set_prop_state") {
                                extra = {
                                  type: "set_prop_state",
                                  propId: tr.linkedPropId ?? sceneProps[0]?.id ?? "",
                                  state: "open"
                                };
                              } else if (kind === "start_battle") {
                                extra = {
                                  type: "start_battle",
                                  encounterId: battles[0]?.id ?? ""
                                };
                              } else if (kind === "give_item") {
                                extra = {
                                  type: "give_item",
                                  itemId: items[0]?.id ?? "pocion_vida",
                                  quantity: 1
                                };
                              } else if (kind === "play_sfx") {
                                extra = { type: "play_sfx", sfx: "chime" };
                              } else if (kind === "notify") {
                                extra = { type: "notify", message: "¡Hecho!" };
                              }
                              if (extra) {
                                updateSceneTrigger(tr.id, (prev) => ({
                                  ...prev,
                                  actions: [...prev.actions, extra!]
                                }));
                              }
                            }}
                            className="cursor-pointer rounded border border-dashed border-slate-700 bg-slate-950/80 px-1 py-0.5 text-[9px] text-slate-400 outline-none hover:border-emerald-400/50 hover:text-emerald-200"
                          >
                            <option value="">+ Acción</option>
                            <option value="start_battle">Combate RPG</option>
                            <option value="set_prop_state">Estado Prop</option>
                            <option value="give_item">Dar Ítem</option>
                            <option value="play_sfx">SFX</option>
                            <option value="notify">Notificar</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </StudioCard>

          {/* Items Database & Starting Inventory */}
          <StudioCard>
            <StudioSectionTitle
              icon={<Backpack className="h-3.5 w-3.5" />}
              title={`Ítems RPG (${items.length})`}
              accent="amber"
            />

            <div className="space-y-2">
              {items.map((item) => {
                const liveQty = runtimeInventory[item.id] ?? 0;
                const startQty = startingInventory[item.id] ?? 0;
                const isStartEquipped = startingEquipped.includes(item.id);
                const isLiveEquipped = runtimeEquipped.includes(item.id);
                const eff = item.statEffects?.[0];
                return (
                  <div
                    key={item.id}
                    className="space-y-1.5 rounded-lg border border-slate-800 bg-slate-950/70 p-2"
                  >
                    <div className="flex items-center gap-1.5">
                      <input
                        className="min-w-0 flex-1 bg-transparent text-[11px] font-semibold text-slate-100 outline-none"
                        value={item.name}
                        onChange={(e) =>
                          updateItem(item.id, (prev) => ({ ...prev, name: e.target.value }))
                        }
                      />
                      <span
                        className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[9px] text-amber-200"
                        title="Cantidad en vivo durante el playtest"
                      >
                        ×{liveQty}
                      </span>
                      {liveQty > 0 && item.kind === "equipment" && (
                        <button
                          type="button"
                          onClick={() => toggleEquipItem(item.id)}
                          className={`cursor-pointer rounded px-1.5 py-0.5 text-[9px] font-semibold ${
                            isLiveEquipped
                              ? "bg-sky-500/30 text-sky-200 ring-1 ring-sky-400/50"
                              : "bg-slate-800 text-slate-200 hover:bg-slate-700"
                          }`}
                        >
                          {isLiveEquipped ? "Equipado" : "Equipar"}
                        </button>
                      )}
                      {liveQty > 0 && (item.kind === "consumable" || (item.statEffects?.length ?? 0) > 0) && (
                        <button
                          type="button"
                          onClick={() => useInventoryItem(item.id)}
                          className="cursor-pointer rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-300 hover:bg-emerald-500/35"
                        >
                          Usar
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        className="cursor-pointer text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>

                    <div className="grid grid-cols-[1fr_68px] gap-1.5 text-[10px]">
                      <select
                        className="studio-input"
                        value={item.kind}
                        onChange={(e) =>
                          updateItem(item.id, (prev) => ({
                            ...prev,
                            kind: e.target.value as ItemKind
                          }))
                        }
                      >
                        <option value="consumable">Consumible</option>
                        <option value="key">Llave</option>
                        <option value="equipment">Equipo</option>
                        <option value="material">Material</option>
                      </select>
                      <label className="flex items-center gap-1 rounded border border-slate-800 bg-slate-900 px-1.5 text-[9.5px] text-slate-400">
                        Ini
                        <input
                          type="number"
                          min={0}
                          max={99}
                          className="w-full bg-transparent text-right font-mono text-slate-100 outline-none"
                          value={startQty}
                          onChange={(e) =>
                            setStartingInventoryItem(item.id, Number(e.target.value) || 0)
                          }
                        />
                      </label>
                    </div>

                    <input
                      className="studio-input text-[10px]"
                      placeholder="Descripción del ítem..."
                      value={item.description}
                      onChange={(e) =>
                        updateItem(item.id, (prev) => ({ ...prev, description: e.target.value }))
                      }
                    />

                    {item.kind === "equipment" && (
                      <div className="space-y-1">
                        <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                          <label className="flex items-center gap-1 rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 text-[9.5px] text-rose-300">
                            <Swords className="h-3 w-3 shrink-0" />
                            <span>ATK +</span>
                            <input
                              type="number"
                              className="w-full bg-transparent text-right font-mono text-slate-100 outline-none"
                              value={item.atkBonus ?? 0}
                              onChange={(e) =>
                                updateItem(item.id, (prev) => ({
                                  ...prev,
                                  atkBonus: Number(e.target.value) || 0
                                }))
                              }
                            />
                          </label>
                          <label className="flex items-center gap-1 rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 text-[9.5px] text-sky-300">
                            <Shield className="h-3 w-3 shrink-0" />
                            <span>DEF +</span>
                            <input
                              type="number"
                              className="w-full bg-transparent text-right font-mono text-slate-100 outline-none"
                              value={item.defBonus ?? 0}
                              onChange={(e) =>
                                updateItem(item.id, (prev) => ({
                                  ...prev,
                                  defBonus: Number(e.target.value) || 0
                                }))
                              }
                            />
                          </label>
                        </div>
                        <label className="flex cursor-pointer items-center gap-1.5 text-[9.5px] text-slate-300">
                          <input
                            type="checkbox"
                            checked={isStartEquipped}
                            onChange={() => toggleStartingEquippedItem(item.id)}
                            className="accent-sky-400"
                          />
                          Equipado al iniciar
                        </label>
                      </div>
                    )}

                    {item.kind === "consumable" && (
                      <div className="grid grid-cols-[1fr_54px_56px] gap-1 text-[10px]">
                        <input
                          className="studio-input font-mono"
                          placeholder="var (ej: hp)"
                          value={eff?.variable ?? "hp"}
                          onChange={(e) =>
                            updateItem(item.id, (prev) => ({
                              ...prev,
                              statEffects: [
                                {
                                  variable: e.target.value,
                                  op: eff?.op ?? "add",
                                  value: eff?.value ?? 20
                                }
                              ]
                            }))
                          }
                        />
                        <select
                          className="studio-input font-mono"
                          value={eff?.op ?? "add"}
                          onChange={(e) =>
                            updateItem(item.id, (prev) => ({
                              ...prev,
                              statEffects: [
                                {
                                  variable: eff?.variable ?? "hp",
                                  op: e.target.value as "set" | "add" | "toggle",
                                  value: eff?.value ?? 20
                                }
                              ]
                            }))
                          }
                        >
                          <option value="add">+</option>
                          <option value="set">=</option>
                        </select>
                        <input
                          type="number"
                          className="studio-input font-mono"
                          value={Number(eff?.value ?? 20)}
                          onChange={(e) =>
                            updateItem(item.id, (prev) => ({
                              ...prev,
                              statEffects: [
                                {
                                  variable: eff?.variable ?? "hp",
                                  op: eff?.op ?? "add",
                                  value: Number(e.target.value) || 0
                                }
                              ]
                            }))
                          }
                        />
                      </div>
                    )}
                    <div className="font-mono text-[8.5px] text-slate-500">
                      ID: {item.id} · DSL: @give_item {item.id} · Cond: item:{item.id} &gt;= 1
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex gap-1.5 pt-1">
              <input
                className="studio-input flex-1"
                placeholder="Nuevo ítem..."
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
              />
              <select
                className="studio-input w-24 text-[10px]"
                value={newItemKind}
                onChange={(e) => setNewItemKind(e.target.value as ItemKind)}
              >
                <option value="consumable">Consum.</option>
                <option value="key">Llave</option>
                <option value="equipment">Equipo</option>
                <option value="material">Mat.</option>
              </select>
              <button
                type="button"
                className="studio-btn-primary shrink-0"
                onClick={() => {
                  const name = newItemName.trim();
                  if (!name) return;
                  const slug =
                    name
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, "_")
                      .replace(/^_|_$/g, "") || `item_${Date.now().toString(36)}`;
                  const id = items.some((i) => i.id === slug)
                    ? `${slug}_${Date.now().toString(36).slice(-3)}`
                    : slug;
                  addItem({
                    id,
                    name,
                    description: "",
                    kind: newItemKind,
                    stackable: newItemKind !== "equipment",
                    maxStack: newItemKind === "equipment" ? 1 : 99,
                    atkBonus: newItemKind === "equipment" ? 5 : undefined,
                    defBonus: newItemKind === "equipment" ? 0 : undefined,
                    statEffects:
                      newItemKind === "consumable"
                        ? [{ variable: "hp", op: "add", value: 25 }]
                        : undefined
                  });
                  setNewItemName("");
                }}
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </StudioCard>

          {/* 3D Turn-Based Battle Encounters */}
          <StudioCard>
            <div className="flex items-center justify-between gap-2">
              <StudioSectionTitle
                icon={<Swords className="h-3.5 w-3.5" />}
                title={`Combate 3D (${battles.length})`}
                accent="fuchsia"
              />
              <button
                type="button"
                className="studio-btn-primary shrink-0 py-1 px-2 text-[10px]"
                onClick={() => {
                  const enemyChar = characters.find((c) => c.controllerMode !== "third_person") ?? characters[0];
                  addBattleEncounter(
                    createDefaultBattleEncounter({
                      enemyCharacterId: enemyChar?.id,
                      enemyName: enemyChar?.name ?? "Rival"
                    })
                  );
                }}
              >
                <Plus className="h-3 w-3" /> Encuentro
              </button>
            </div>

            {battles.length === 0 ? (
              <p className="text-[10px] text-slate-400">
                Crea encuentros por turnos y lánzalos desde triggers 3D, eventos o con{" "}
                <code className="font-mono text-rose-300">@battle id</code>.
              </p>
            ) : (
              <div className="space-y-2">
                {battles.map((enc) => (
                  <div
                    key={enc.id}
                    className="space-y-1.5 rounded-lg border border-slate-800 bg-slate-950/70 p-2"
                  >
                    <div className="flex items-center gap-1.5">
                      <input
                        className="min-w-0 flex-1 bg-transparent text-[11px] font-semibold text-slate-100 outline-none"
                        value={enc.name}
                        onChange={(e) =>
                          updateBattleEncounter(enc.id, (prev) => ({
                            ...prev,
                            name: e.target.value
                          }))
                        }
                      />
                      <button
                        type="button"
                        title="Probar este encuentro ahora"
                        onClick={() => startBattle(enc.id)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded bg-rose-500/20 px-1.5 py-0.5 text-[9.5px] font-semibold text-rose-200 hover:bg-rose-500/35"
                      >
                        <Play className="h-2.5 w-2.5 fill-current" />
                        Probar
                      </button>
                      <button
                        type="button"
                        onClick={() => removeBattleEncounter(enc.id)}
                        className="cursor-pointer text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                      <input
                        className="studio-input"
                        placeholder="Nombre enemigo"
                        value={enc.enemyName}
                        onChange={(e) =>
                          updateBattleEncounter(enc.id, (prev) => ({
                            ...prev,
                            enemyName: e.target.value
                          }))
                        }
                      />
                      <select
                        className="studio-input"
                        value={enc.enemyCharacterId ?? ""}
                        onChange={(e) =>
                          updateBattleEncounter(enc.id, (prev) => ({
                            ...prev,
                            enemyCharacterId: e.target.value || undefined
                          }))
                        }
                      >
                        <option value="">(Sin VRM 3D)</option>
                        {characters.map((ch) => (
                          <option key={ch.id} value={ch.id}>
                            {ch.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-5 gap-1 text-[9.5px]">
                      <label className="space-y-0.5 text-slate-400">
                        <span>HP</span>
                        <input
                          type="number"
                          min={1}
                          className="studio-input font-mono text-[10px]"
                          value={enc.enemyMaxHp}
                          onChange={(e) =>
                            updateBattleEncounter(enc.id, (prev) => ({
                              ...prev,
                              enemyMaxHp: Math.max(1, Number(e.target.value) || 1)
                            }))
                          }
                        />
                      </label>
                      <label className="space-y-0.5 text-slate-400">
                        <span>ATK</span>
                        <input
                          type="number"
                          min={1}
                          className="studio-input font-mono text-[10px]"
                          value={enc.enemyAtk}
                          onChange={(e) =>
                            updateBattleEncounter(enc.id, (prev) => ({
                              ...prev,
                              enemyAtk: Math.max(1, Number(e.target.value) || 1)
                            }))
                          }
                        />
                      </label>
                      <label className="space-y-0.5 text-slate-400">
                        <span>DEF</span>
                        <input
                          type="number"
                          min={0}
                          className="studio-input font-mono text-[10px]"
                          value={enc.enemyDef}
                          onChange={(e) =>
                            updateBattleEncounter(enc.id, (prev) => ({
                              ...prev,
                              enemyDef: Math.max(0, Number(e.target.value) || 0)
                            }))
                          }
                        />
                      </label>
                      <label className="space-y-0.5 text-slate-400">
                        <span>EXP</span>
                        <input
                          type="number"
                          min={0}
                          className="studio-input font-mono text-[10px]"
                          value={enc.rewardExp}
                          onChange={(e) =>
                            updateBattleEncounter(enc.id, (prev) => ({
                              ...prev,
                              rewardExp: Math.max(0, Number(e.target.value) || 0)
                            }))
                          }
                        />
                      </label>
                      <label className="space-y-0.5 text-slate-400">
                        <span>Oro</span>
                        <input
                          type="number"
                          min={0}
                          className="studio-input font-mono text-[10px]"
                          value={enc.rewardGold}
                          onChange={(e) =>
                            updateBattleEncounter(enc.id, (prev) => ({
                              ...prev,
                              rewardGold: Math.max(0, Number(e.target.value) || 0)
                            }))
                          }
                        />
                      </label>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <select
                        className="studio-input flex-1 text-[10px]"
                        value={enc.rewardItemId ?? ""}
                        onChange={(e) =>
                          updateBattleEncounter(enc.id, (prev) => ({
                            ...prev,
                            rewardItemId: e.target.value || undefined,
                            rewardItemQty: e.target.value ? prev.rewardItemQty ?? 1 : undefined
                          }))
                        }
                      >
                        <option value="">(Sin ítem de recompensa)</option>
                        {items.map((it) => (
                          <option key={it.id} value={it.id}>
                            + {it.name}
                          </option>
                        ))}
                      </select>
                      <label className="flex shrink-0 cursor-pointer items-center gap-1 text-[9.5px] text-slate-300">
                        <input
                          type="checkbox"
                          checked={enc.canFlee ?? true}
                          onChange={(e) =>
                            updateBattleEncounter(enc.id, (prev) => ({
                              ...prev,
                              canFlee: e.target.checked
                            }))
                          }
                          className="accent-rose-400"
                        />
                        Huir
                      </label>
                    </div>

                    <div className="font-mono text-[8.5px] text-slate-500">
                      ID: {enc.id} · DSL: @battle {enc.id}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </StudioCard>
        </div>
      )}

      {/* SUBTAB 3: EVENTS */}
      {subTab === "events" && (
        <div className="flex-1 space-y-2.5 overflow-y-auto pr-0.5 text-[11px]">
          <button
            className="studio-btn-primary w-full"
            onClick={() =>
              addEventRule({
                id: `ev_${Date.now().toString(36)}`,
                name: `Evento ${events.length + 1}`,
                enabled: true,
                once: false,
                trigger: { type: "manual" },
                conditions: [],
                actions: [{ type: "notify", message: "¡Evento disparado correctamente!" }]
              })
            }
          >
            <Plus className="h-3.5 w-3.5" /> Nuevo Evento
          </button>

          {events.map((rule) => {
            const firstAction = rule.actions[0];
            return (
              <div
                key={rule.id}
                className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/70 p-2.5"
              >
                <div className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={rule.enabled}
                    onChange={(e) =>
                      updateEventRule(rule.id, (r) => ({ ...r, enabled: e.target.checked }))
                    }
                    className="accent-sky-400"
                  />
                  <input
                    className="flex-1 bg-transparent text-xs font-semibold text-slate-100 outline-none"
                    value={rule.name}
                    onChange={(e) => updateEventRule(rule.id, (r) => ({ ...r, name: e.target.value }))}
                  />
                  <button
                    className="studio-btn py-1 text-[10px]"
                    title="Ejecutar ahora para probar"
                    onClick={() => {
                      triggerEvent(rule.id);
                      setStatusMessage(`Evento probado: ${rule.name}`);
                    }}
                  >
                    <Play className="h-3 w-3 text-emerald-400" /> Probar
                  </button>
                  <button
                    className="text-slate-500 hover:text-rose-400"
                    onClick={() => removeEventRule(rule.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Trigger */}
                <label className="block space-y-0.5 text-[10px] text-slate-400">
                  <span>Disparador (Trigger)</span>
                  <select
                    className="studio-input"
                    value={rule.trigger.type}
                    onChange={(e) => {
                      const t = e.target.value as GameEventTrigger["type"];
                      let trigger: GameEventTrigger;
                      if (t === "on_variable_change") {
                        trigger = { type: t, variable: Object.keys(variables)[0] ?? "afinidad" };
                      } else if (t === "on_proximity") {
                        trigger = {
                          type: t,
                          characterId: characters[0]?.id ?? "hana",
                          targetCharacterId: characters[1]?.id,
                          radius: 2.2
                        };
                      } else if (t === "on_dialogue_end") {
                        trigger = { type: t };
                      } else if (t === "on_quest_completed") {
                        trigger = { type: t, questId: quests[0]?.id ?? "" };
                      } else if (t === "on_fsm_state") {
                        trigger = { type: t, characterId: targetCharId, stateId: "greet" };
                      } else if (t === "on_scene_start") {
                        trigger = { type: t };
                      } else {
                        trigger = { type: "manual" };
                      }
                      updateEventRule(rule.id, (r) => ({ ...r, trigger }));
                    }}
                  >
                    <option value="on_scene_start">Al iniciar escena</option>
                    <option value="on_variable_change">Al cambiar variable</option>
                    <option value="on_proximity">Proximidad entre personajes</option>
                    <option value="on_dialogue_end">Al terminar diálogo</option>
                    <option value="on_quest_completed">Al completar misión</option>
                    <option value="on_fsm_state">Al entrar estado FSM</option>
                    <option value="manual">Manual</option>
                  </select>
                </label>

                {rule.trigger.type === "on_variable_change" && (
                  <input
                    className="studio-input font-mono text-[10px]"
                    placeholder="Nombre de variable"
                    value={rule.trigger.variable}
                    onChange={(e) =>
                      updateEventRule(rule.id, (r) => ({
                        ...r,
                        trigger: { type: "on_variable_change", variable: e.target.value }
                      }))
                    }
                  />
                )}

                {/* Condition quick editor */}
                {rule.conditions.length > 0 && (
                  <div className="flex items-center gap-1 rounded bg-slate-950/70 p-1.5 text-[10px]">
                    <span className="text-slate-400">Si:</span>
                    <input
                      className="w-24 rounded border border-slate-700 bg-slate-900 px-1 py-0.5 font-mono"
                      value={rule.conditions[0].variable}
                      onChange={(e) =>
                        updateEventRule(rule.id, (r) => ({
                          ...r,
                          conditions: [{ ...r.conditions[0], variable: e.target.value }, ...r.conditions.slice(1)]
                        }))
                      }
                    />
                    <select
                      className="rounded border border-slate-700 bg-slate-900 px-1 py-0.5 font-mono"
                      value={rule.conditions[0].op}
                      onChange={(e) =>
                        updateEventRule(rule.id, (r) => ({
                          ...r,
                          conditions: [
                            { ...r.conditions[0], op: e.target.value as ConditionOp },
                            ...r.conditions.slice(1)
                          ]
                        }))
                      }
                    >
                      <option value="==">==</option>
                      <option value="!=">!=</option>
                      <option value=">">&gt;</option>
                      <option value=">=">&gt;=</option>
                      <option value="<">&lt;</option>
                      <option value="<=">&lt;=</option>
                    </select>
                    <input
                      className="w-16 rounded border border-slate-700 bg-slate-900 px-1 py-0.5 font-mono"
                      value={String(rule.conditions[0].value)}
                      onChange={(e) =>
                        updateEventRule(rule.id, (r) => ({
                          ...r,
                          conditions: [
                            { ...r.conditions[0], value: parseInputScalar(e.target.value) },
                            ...r.conditions.slice(1)
                          ]
                        }))
                      }
                    />
                  </div>
                )}

                {/* Primary Action */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span>Acción principal</span>
                    <label className="flex cursor-pointer items-center gap-1">
                      <input
                        type="checkbox"
                        checked={Boolean(rule.once)}
                        onChange={(e) => updateEventRule(rule.id, (r) => ({ ...r, once: e.target.checked }))}
                        className="accent-sky-400"
                      />
                      Solo 1 vez
                    </label>
                  </div>
                  <select
                    className="studio-input"
                    value={firstAction?.type ?? "notify"}
                    onChange={(e) => {
                      const type = e.target.value as GameAction["type"];
                      let nextAction: GameAction;
                      if (type === "set_light") {
                        nextAction = { type, lightPreset: "neon_night" };
                      } else if (type === "set_particles") {
                        nextAction = { type, sceneParticles: "sakura" };
                      } else if (type === "play_cinematic") {
                        nextAction = { type, cinematicId: project.cinematics[0]?.id ?? "" };
                      } else if (type === "set_anim") {
                        nextAction = { type, characterId: targetCharId, animation: "wave", expression: "happy" };
                      } else if (type === "set_var") {
                        nextAction = { type, variable: "afinidad", op: "add", value: 1 };
                      } else if (type === "give_item") {
                        nextAction = { type, itemId: items[0]?.id ?? "pocion_vida", quantity: 1 };
                      } else if (type === "remove_item") {
                        nextAction = { type, itemId: items[0]?.id ?? "pocion_vida", quantity: 1 };
                      } else if (type === "start_dialogue") {
                        nextAction = { type, dialogueId: project.dialogues[0]?.id ?? "main_story" };
                      } else if (type === "start_battle") {
                        nextAction = { type, encounterId: battles[0]?.id ?? "" };
                      } else if (type === "change_scene") {
                        nextAction = { type, sceneId: project.scenes[0]?.id ?? "scene_main", fade: "fade_black" };
                      } else {
                        nextAction = { type: "notify", message: "¡Evento ejecutado!" };
                      }
                      updateEventRule(rule.id, (r) => ({
                        ...r,
                        actions: [nextAction, ...r.actions.slice(1)]
                      }));
                    }}
                  >
                    <option value="notify">Mostrar Notificación</option>
                    <option value="start_dialogue">Iniciar Diálogo</option>
                    <option value="start_battle">Iniciar Combate RPG</option>
                    <option value="give_item">Dar Ítem RPG</option>
                    <option value="remove_item">Quitar Ítem RPG</option>
                    <option value="change_scene">Cambiar Escena</option>
                    <option value="set_light">Cambiar Iluminación</option>
                    <option value="set_particles">Cambiar Partículas</option>
                    <option value="set_anim">Animación de Personaje</option>
                    <option value="play_cinematic">Reproducir Cinemática</option>
                    <option value="set_var">Modificar Variable</option>
                  </select>

                  {firstAction?.type === "notify" && (
                    <input
                      className="studio-input text-[10px]"
                      value={firstAction.message}
                      onChange={(e) =>
                        updateEventRule(rule.id, (r) => ({
                          ...r,
                          actions: [{ type: "notify", message: e.target.value }, ...r.actions.slice(1)]
                        }))
                      }
                    />
                  )}
                  {firstAction?.type === "start_battle" && (
                    <select
                      className="studio-input text-[10px]"
                      value={firstAction.encounterId}
                      onChange={(e) =>
                        updateEventRule(rule.id, (r) => ({
                          ...r,
                          actions: [
                            { type: "start_battle", encounterId: e.target.value },
                            ...r.actions.slice(1)
                          ]
                        }))
                      }
                    >
                      <option value="">(Elegir encuentro)</option>
                      {battles.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.id})
                        </option>
                      ))}
                    </select>
                  )}
                  {(firstAction?.type === "give_item" || firstAction?.type === "remove_item") && (
                    <div className="grid grid-cols-[1fr_60px] gap-1">
                      <input
                        className="studio-input font-mono text-[10px]"
                        value={firstAction.itemId}
                        onChange={(e) =>
                          updateEventRule(rule.id, (r) => ({
                            ...r,
                            actions: [
                              { ...firstAction, itemId: e.target.value },
                              ...r.actions.slice(1)
                            ]
                          }))
                        }
                      />
                      <input
                        type="number"
                        min={1}
                        className="studio-input font-mono text-[10px]"
                        value={firstAction.quantity ?? 1}
                        onChange={(e) =>
                          updateEventRule(rule.id, (r) => ({
                            ...r,
                            actions: [
                              { ...firstAction, quantity: Math.max(1, Number(e.target.value) || 1) },
                              ...r.actions.slice(1)
                            ]
                          }))
                        }
                      />
                    </div>
                  )}
                  {firstAction?.type === "start_dialogue" && (
                    <select
                      className="studio-input text-[10px]"
                      value={firstAction.dialogueId}
                      onChange={(e) =>
                        updateEventRule(rule.id, (r) => ({
                          ...r,
                          actions: [
                            { ...firstAction, dialogueId: e.target.value },
                            ...r.actions.slice(1)
                          ]
                        }))
                      }
                    >
                      {project.dialogues.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.id})
                        </option>
                      ))}
                    </select>
                  )}
                  {firstAction?.type === "change_scene" && (
                    <select
                      className="studio-input text-[10px]"
                      value={firstAction.sceneId}
                      onChange={(e) =>
                        updateEventRule(rule.id, (r) => ({
                          ...r,
                          actions: [
                            { ...firstAction, sceneId: e.target.value },
                            ...r.actions.slice(1)
                          ]
                        }))
                      }
                    >
                      {project.scenes.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.id})
                        </option>
                      ))}
                    </select>
                  )}
                  {firstAction?.type === "set_light" && (
                    <select
                      className="studio-input"
                      value={firstAction.lightPreset}
                      onChange={(e) =>
                        updateEventRule(rule.id, (r) => ({
                          ...r,
                          actions: [
                            { type: "set_light", lightPreset: e.target.value as LightingPresetId },
                            ...r.actions.slice(1)
                          ]
                        }))
                      }
                    >
                      <option value="sunny_day">Día Soleado</option>
                      <option value="anime_sunset">Atardecer Anime</option>
                      <option value="neon_night">Noche Neón</option>
                      <option value="studio">Estudio</option>
                      <option value="dramatic">Dramático</option>
                    </select>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* SUBTAB 3: PRE-MADE FSM & SMALL NEURAL NETWORK (ONNX / TINY MLP) */}
      {subTab === "ai" && (
        <div className="flex-1 space-y-3 overflow-y-auto pr-0.5 text-[11px]">
          {/* Simulation Toggle */}
          <div className="flex gap-1.5">
            <button
              onClick={toggleAiSimulation}
              className={
                aiSimulationActive
                  ? "studio-btn flex-1 border-emerald-400/70 bg-emerald-500/20 text-emerald-200"
                  : "studio-btn-primary flex-1"
              }
            >
              <Activity className="h-3.5 w-3.5" />
              {aiSimulationActive ? "Simulación IA Activa" : "Simular IA en Vivo"}
            </button>
            <button className="studio-btn" title="Reiniciar posiciones y estados" onClick={handleResetPositions}>
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Character Target Selector */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-2.5">
            <div className="mb-1 flex items-center justify-between text-[10px] text-slate-400">
              <span>Personaje controlado por FSM / IA</span>
              {liveFsmState && (
                <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-emerald-300">
                  {liveFsmState.stateName}
                </span>
              )}
            </div>
            <select
              className="studio-input"
              value={targetCharId}
              onChange={(e) => useProjectStore.getState().setSelectedCharacterId(e.target.value)}
            >
              {characters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.id})
                </option>
              ))}
            </select>
          </div>

          {/* Pre-made FSM Templates */}
          <StudioCard>
            <StudioSectionTitle
              icon={<Sparkles className="h-3.5 w-3.5" />}
              title="Máquinas de Estado Pre-hechas"
              accent="sky"
            />

            <div className="grid grid-cols-2 gap-1.5">
              {FSM_PRESET_META.map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => handleApplyFsmPreset(preset.id)}
                  title={preset.description}
                  className={`cursor-pointer rounded-lg border px-2 py-1.5 text-left text-[11px] font-medium transition ${
                    activeFsm?.preset === preset.id
                      ? "border-sky-400 bg-sky-500/20 text-sky-100"
                      : "border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-600"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {activeFsm && (
              <div className="space-y-2 pt-1">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span>Mapa Visual de Estados FSM</span>
                    <span className="text-emerald-300">
                      {aiSimulationActive ? "Clic en estado para forzar" : "Activa IA para ver pulso"}
                    </span>
                  </div>
                  <VisualNodeGraph
                    heightClass="h-44"
                    nodes={activeFsm.states.map((st) => ({
                      id: st.id,
                      title: st.name,
                      subtitle: `${st.behavior} · ${st.animation}`,
                      badge: st.id === liveFsmState?.stateId ? "VIVO" : undefined,
                      accent:
                        st.behavior === "neural_decide"
                          ? "fuchsia"
                          : st.behavior === "patrol"
                            ? "amber"
                            : "sky",
                      active: st.id === liveFsmState?.stateId
                    }))}
                    edges={activeFsm.transitions.map((tr) => {
                      const label =
                        tr.trigger.type === "player_distance"
                          ? `Dist ${tr.trigger.op}${tr.trigger.distance}m`
                          : tr.trigger.type === "timer"
                            ? `Timer ${tr.trigger.seconds}s`
                            : tr.trigger.type === "variable"
                              ? `Var ${tr.trigger.condition.variable}`
                              : `IA #${tr.trigger.actionIndex}`;
                      return {
                        id: tr.id,
                        from: tr.fromStateId,
                        to: tr.toStateId,
                        label,
                        highlight: tr.fromStateId === liveFsmState?.stateId
                      };
                    })}
                    selectedNodeId={liveFsmState?.stateId ?? activeFsm.initialStateId}
                    onSelectNode={(stateId) => {
                      if (aiSimulationActive) {
                        forceFsmState(targetCharId, stateId);
                        setStatusMessage(`Estado FSM forzado a '${stateId}'.`);
                      }
                    }}
                  />
                </div>

                <div className="flex items-center justify-between text-[10px] text-slate-400">
                  <span>Estados de {activeFsm.name}</span>
                  <label className="flex cursor-pointer items-center gap-1 text-slate-300">
                    <input
                      type="checkbox"
                      checked={activeFsm.enabled}
                      onChange={(e) => upsertStateMachine({ ...activeFsm, enabled: e.target.checked })}
                      className="accent-sky-400"
                    />
                    Activa
                  </label>
                </div>
                {activeFsm.states.map((st) => (
                  <div key={st.id} className="grid grid-cols-3 gap-1 rounded bg-slate-950/70 p-1.5 text-[10px]">
                    <div className="truncate font-semibold text-slate-200">{st.name}</div>
                    <select
                      className="rounded border border-slate-800 bg-slate-900 px-1 py-0.5 text-slate-300"
                      value={st.behavior}
                      onChange={(e) =>
                        upsertStateMachine({
                          ...activeFsm,
                          states: activeFsm.states.map((item) =>
                            item.id === st.id
                              ? { ...item, behavior: e.target.value as FsmBehaviorKind }
                              : item
                          )
                        })
                      }
                    >
                      <option value="idle">idle</option>
                      <option value="patrol">patrol</option>
                      <option value="approach_player">approach</option>
                      <option value="flee_player">flee</option>
                      <option value="emote">emote</option>
                      <option value="interact">interact</option>
                      <option value="neural_decide">neural</option>
                    </select>
                    <select
                      className="rounded border border-slate-800 bg-slate-900 px-1 py-0.5 text-slate-300"
                      value={st.animation}
                      onChange={(e) =>
                        upsertStateMachine({
                          ...activeFsm,
                          states: activeFsm.states.map((item) =>
                            item.id === st.id ? { ...item, animation: e.target.value } : item
                          )
                        })
                      }
                    >
                      {PROCEDURAL_ANIM_LIST.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.id}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            )}
          </StudioCard>

          {/* Small Neural Network (Tiny MLP / ONNX) */}
          <StudioCard variant="fuchsia">
            <StudioSectionTitle
              icon={<Cpu className="h-3.5 w-3.5" />}
              title="Red Neuronal (MLP / ONNX)"
              accent="fuchsia"
              right={
                <input
                  type="checkbox"
                  checked={Boolean(activeNn?.enabled)}
                  onChange={(e) => {
                    const base = ensureNeuralConfig();
                    upsertNeuralBehavior({ ...base, enabled: e.target.checked });
                  }}
                  className="accent-fuchsia-400"
                />
              }
            />

            {/* Backend Switcher */}
            <StudioSegmentedControl
              size="sm"
              value={activeNn?.backend ?? "builtin_mlp"}
              onChange={(backend) => {
                const base = ensureNeuralConfig();
                upsertNeuralBehavior({ ...base, backend });
              }}
              options={[
                { id: "builtin_mlp", label: "MLP Integrado" },
                { id: "onnx_asset", label: "Modelo .ONNX" }
              ]}
            />

            {(activeNn?.backend ?? "builtin_mlp") === "builtin_mlp" ? (
              <div className="space-y-1.5">
                <select
                  className="studio-input"
                  value={activeNn?.mlpPreset ?? "curious_companion"}
                  onChange={(e) => {
                    const base = ensureNeuralConfig();
                    upsertNeuralBehavior({
                      ...base,
                      mlpPreset: e.target.value as TinyMlpPresetId
                    });
                  }}
                >
                  {NEURAL_PRESET_META.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} — {m.description}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex gap-1.5">
                  <select
                    className="studio-input flex-1"
                    value={activeNn?.onnxAssetId ?? ""}
                    onChange={(e) => {
                      const base = ensureNeuralConfig();
                      upsertNeuralBehavior({ ...base, onnxAssetId: e.target.value });
                    }}
                  >
                    <option value="">Selecciona un .onnx...</option>
                    {onnxAssets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                  <input
                    ref={onnxInputRef}
                    type="file"
                    accept=".onnx"
                    className="hidden"
                    onChange={handleUploadOnnx}
                  />
                  <button className="studio-btn shrink-0" onClick={() => onnxInputRef.current?.click()}>
                    <Upload className="h-3.5 w-3.5 text-fuchsia-400" /> .ONNX
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  <input
                    className="studio-input font-mono"
                    placeholder="input name (input)"
                    value={activeNn?.inputName ?? "input"}
                    onChange={(e) => {
                      const base = ensureNeuralConfig();
                      upsertNeuralBehavior({ ...base, inputName: e.target.value });
                    }}
                  />
                  <input
                    className="studio-input font-mono"
                    placeholder="output name (logits)"
                    value={activeNn?.outputName ?? "logits"}
                    onChange={(e) => {
                      const base = ensureNeuralConfig();
                      upsertNeuralBehavior({ ...base, outputName: e.target.value });
                    }}
                  />
                </div>

                <button
                  className="cursor-pointer text-[10px] text-fuchsia-300 underline"
                  onClick={() => setShowPytorchTip((v) => !v)}
                >
                  {showPytorchTip ? "Ocultar" : "Ver"} ejemplo PyTorch → ONNX
                </button>
                {showPytorchTip && (
                  <pre className="overflow-x-auto rounded bg-slate-950 p-2 font-mono text-[9px] text-emerald-300">
                    {PYTORCH_EXPORT_SNIPPET}
                  </pre>
                )}
              </div>
            )}

            {/* Temperature & Interval */}
            <div className="grid grid-cols-2 gap-2">
              <StudioSlider
                label="Temperatura"
                value={activeNn?.temperature ?? 0.9}
                min={0.2}
                max={2.0}
                step={0.05}
                accent="fuchsia"
                onChange={(temperature) => {
                  const base = ensureNeuralConfig();
                  upsertNeuralBehavior({ ...base, temperature });
                }}
              />
              <StudioSlider
                label="Intervalo"
                value={activeNn?.decisionIntervalSec ?? 0.75}
                min={0.25}
                max={2.5}
                step={0.05}
                accent="fuchsia"
                formatValue={(v) => `${v.toFixed(2)}s`}
                onChange={(decisionIntervalSec) => {
                  const base = ensureNeuralConfig();
                  upsertNeuralBehavior({ ...base, decisionIntervalSec });
                }}
              />
            </div>

            {/* Live Neural Telemetry Visualizer */}
            <div className="space-y-1.5 rounded-lg bg-slate-950/80 p-2">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-semibold text-fuchsia-200">Telemetría en Vivo</span>
                <span className="font-mono text-slate-400">
                  {liveTelemetry ? `${liveTelemetry.inferenceMs} ms · ${liveTelemetry.backend}` : "Inactiva"}
                </span>
              </div>
              {liveTelemetry ? (
                <div className="space-y-1">
                  {liveTelemetry.scores.map((score, i) => {
                    const label = activeNn?.actionLabels[i] ?? `act_${i}`;
                    const pct = Math.round(score * 100);
                    const isWinner = i === liveTelemetry.chosenIndex;
                    return (
                      <div key={label} className="flex items-center gap-2 text-[10px]">
                        <span className={`w-14 font-mono ${isWinner ? "font-bold text-fuchsia-300" : "text-slate-400"}`}>
                          {label}
                        </span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800">
                          <div
                            className={`h-full transition-all duration-200 ${
                              isWinner ? "bg-fuchsia-400" : "bg-sky-500/60"
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="w-8 text-right font-mono text-slate-300">{pct}%</span>
                      </div>
                    );
                  })}
                  <div className="pt-1 font-mono text-[9px] text-slate-500">
                    in: [{liveTelemetry.inputs.map((v) => v.toFixed(2)).join(", ")}]
                  </div>
                </div>
              ) : (
                <div className="text-[10px] text-slate-500">
                  Pulsa &quot;Simular IA en Vivo&quot; para observar inferencia y decisiones en tiempo real.
                </div>
              )}
            </div>
          </StudioCard>
        </div>
      )}
    </div>
  );
};
