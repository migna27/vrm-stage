import React, { useRef, useState } from "react";
import {
  Activity,
  BrainCircuit,
  CheckCircle2,
  Cpu,
  Play,
  Plus,
  RotateCcw,
  ScrollText,
  Sparkles,
  Trash2,
  Upload,
  Zap
} from "lucide-react";
import {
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
  type LightingPresetId,
  type QuestDefinition,
  type TinyMlpPresetId
} from "@vrmstage/project-schema";
import {
  PROCEDURAL_ANIM_LIST,
  type FsmStateChangeEvent,
  type NeuralTelemetryEvent,
  type VRMStageEngine
} from "@vrmstage/engine-core";
import { useProjectStore } from "../store/useProjectStore";
import { PlatformBridge } from "../platform/PlatformBridge";

interface Props {
  engineRef: React.RefObject<VRMStageEngine | null>;
  runtimeVars: Record<string, GameVariableValue>;
  runtimeQuests: QuestDefinition[];
  fsmStates: Record<string, FsmStateChangeEvent>;
  neuralTelemetry: Record<string, NeuralTelemetryEvent>;
}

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

export const GameplayAiPanel: React.FC<Props> = ({
  engineRef,
  runtimeVars,
  runtimeQuests,
  fsmStates,
  neuralTelemetry
}) => {
  const {
    project,
    selectedCharacterId,
    aiSimulationActive,
    setAiSimulationActive,
    setProjectVariable,
    removeProjectVariable,
    addQuest,
    updateQuest,
    removeQuest,
    addEventRule,
    updateEventRule,
    removeEventRule,
    upsertStateMachine,
    upsertNeuralBehavior,
    addAsset,
    setStatusMessage
  } = useProjectStore();

  const [subTab, setSubTab] = useState<"quests" | "events" | "ai">("quests");
  const [newVarName, setNewVarName] = useState("");
  const [newVarVal, setNewVarVal] = useState("0");
  const [newQuestTitle, setNewQuestTitle] = useState("");
  const [newObjText, setNewObjText] = useState<Record<string, string>>({});
  const [showPytorchTip, setShowPytorchTip] = useState(false);
  const onnxInputRef = useRef<HTMLInputElement>(null);

  const activeScene = project.scenes.find((s) => s.id === project.activeSceneId) ?? project.scenes[0];
  const characters = activeScene?.characters ?? [];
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

  const toggleAiSimulation = () => {
    const next = !aiSimulationActive;
    setAiSimulationActive(next);
    engineRef.current?.setAiSimulationActive(next);
    setStatusMessage(next ? "Simulación de FSM / IA activada en vivo." : "Simulación de IA pausada.");
  };

  const handleResetPositions = () => {
    engineRef.current?.resetGameplayState();
    setStatusMessage("Escena, variables, misiones y estados FSM reiniciados.");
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
      setAiSimulationActive(true);
      engineRef.current?.setAiSimulationActive(true);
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
      <div className="grid grid-cols-3 gap-1 rounded-xl border border-slate-800 bg-slate-950/90 p-1">
        <button
          onClick={() => setSubTab("quests")}
          className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-medium cursor-pointer ${
            subTab === "quests"
              ? "bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          <ScrollText className="h-3.5 w-3.5" /> Misiones
        </button>
        <button
          onClick={() => setSubTab("events")}
          className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-medium cursor-pointer ${
            subTab === "events"
              ? "bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          <Zap className="h-3.5 w-3.5" /> Eventos
        </button>
        <button
          onClick={() => setSubTab("ai")}
          className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-medium cursor-pointer ${
            subTab === "ai"
              ? "bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          <BrainCircuit className="h-3.5 w-3.5" /> FSM / IA
        </button>
      </div>

      {/* SUBTAB 1: QUESTS & VARIABLES */}
      {subTab === "quests" && (
        <div className="flex-1 space-y-3 overflow-y-auto pr-0.5">
          {/* Variables */}
          <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="font-semibold uppercase tracking-wider text-sky-300">
                Variables del Juego
              </span>
              <span className="text-[10px] text-slate-400">Inicial / Vivo</span>
            </div>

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
          </div>

          {/* Quests */}
          <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-[11px]">
            <div className="font-semibold uppercase tracking-wider text-amber-300">
              Misiones ({quests.length})
            </div>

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
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                        displayStatus === "completed"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : displayStatus === "active"
                            ? "bg-amber-500/20 text-amber-300"
                            : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {displayStatus}
                    </span>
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
          </div>
        </div>
      )}

      {/* SUBTAB 2: EVENTS */}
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
                      engineRef.current?.triggerEvent(rule.id);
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
          <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-sky-300">
                <Sparkles className="h-3.5 w-3.5" /> Máquinas de Estado Pre-hechas
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {FSM_PRESET_META.map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => handleApplyFsmPreset(preset.id)}
                  title={preset.description}
                  className={`rounded-lg border px-2 py-1.5 text-left text-[11px] font-medium transition cursor-pointer ${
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
              <div className="space-y-1.5 pt-1">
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
          </div>

          {/* Small Neural Network (Tiny MLP / ONNX) */}
          <div className="space-y-2.5 rounded-xl border border-fuchsia-500/25 bg-fuchsia-950/15 p-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-fuchsia-300">
                <Cpu className="h-3.5 w-3.5" /> Red Neuronal (MLP / ONNX)
              </span>
              <input
                type="checkbox"
                checked={Boolean(activeNn?.enabled)}
                onChange={(e) => {
                  const base = ensureNeuralConfig();
                  upsertNeuralBehavior({ ...base, enabled: e.target.checked });
                }}
                className="accent-fuchsia-400"
              />
            </div>

            {/* Backend Switcher */}
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-950/80 p-1 text-[10px]">
              <button
                onClick={() => {
                  const base = ensureNeuralConfig();
                  upsertNeuralBehavior({ ...base, backend: "builtin_mlp" });
                }}
                className={`rounded py-1 font-medium cursor-pointer ${
                  (activeNn?.backend ?? "builtin_mlp") === "builtin_mlp"
                    ? "bg-fuchsia-500/25 text-fuchsia-200"
                    : "text-slate-400"
                }`}
              >
                MLP Integrado
              </button>
              <button
                onClick={() => {
                  const base = ensureNeuralConfig();
                  upsertNeuralBehavior({ ...base, backend: "onnx_asset" });
                }}
                className={`rounded py-1 font-medium cursor-pointer ${
                  activeNn?.backend === "onnx_asset"
                    ? "bg-fuchsia-500/25 text-fuchsia-200"
                    : "text-slate-400"
                }`}
              >
                Modelo .ONNX
              </button>
            </div>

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
                  className="text-[10px] text-fuchsia-300 underline cursor-pointer"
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
            <div className="grid grid-cols-2 gap-2 text-[10px]">
              <label>
                <span className="text-slate-400">
                  Temp: {(activeNn?.temperature ?? 0.9).toFixed(2)}
                </span>
                <input
                  type="range"
                  min={0.2}
                  max={2.0}
                  step={0.05}
                  value={activeNn?.temperature ?? 0.9}
                  onChange={(e) => {
                    const base = ensureNeuralConfig();
                    upsertNeuralBehavior({ ...base, temperature: Number(e.target.value) });
                  }}
                  className="w-full accent-fuchsia-400"
                />
              </label>
              <label>
                <span className="text-slate-400">
                  Intervalo: {(activeNn?.decisionIntervalSec ?? 0.75).toFixed(2)}s
                </span>
                <input
                  type="range"
                  min={0.25}
                  max={2.5}
                  step={0.05}
                  value={activeNn?.decisionIntervalSec ?? 0.75}
                  onChange={(e) => {
                    const base = ensureNeuralConfig();
                    upsertNeuralBehavior({ ...base, decisionIntervalSec: Number(e.target.value) });
                  }}
                  className="w-full accent-fuchsia-400"
                />
              </label>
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
          </div>
        </div>
      )}
    </div>
  );
};
