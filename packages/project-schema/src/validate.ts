import type { VRMStageProject } from "./types.js";

export interface ValidationIssue {
  path: string;
  severity: "error" | "warning";
  message: string;
}

export function validateProject(project: unknown): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!project || typeof project !== "object") {
    return [{ path: "$", severity: "error", message: "El proyecto debe ser un objeto JSON válido." }];
  }

  const p = project as Partial<VRMStageProject>;
  if (p.schemaVersion !== "1.0.0") {
    issues.push({
      path: "$.schemaVersion",
      severity: "error",
      message: `Versión de esquema no soportada: ${String(p.schemaVersion)}`
    });
  }

  if (!Array.isArray(p.scenes) || p.scenes.length === 0) {
    issues.push({ path: "$.scenes", severity: "error", message: "El proyecto debe contener al menos una escena." });
  }

  const sceneIds = new Set((p.scenes ?? []).map((s) => s.id));
  if (!p.activeSceneId || !sceneIds.has(p.activeSceneId)) {
    issues.push({
      path: "$.activeSceneId",
      severity: "error",
      message: `La escena activa '${String(p.activeSceneId)}' no existe en scenes.`
    });
  }

  const assetIds = new Set((p.assets ?? []).map((a) => a.id));
  const cinematicIds = new Set((p.cinematics ?? []).map((c) => c.id));
  const questIds = new Set((p.quests ?? []).map((q) => q.id));

  for (const scene of p.scenes ?? []) {
    for (const char of scene.characters ?? []) {
      if (char.assetId !== "builtin:demo-humanoid" && !assetIds.has(char.assetId)) {
        issues.push({
          path: `$.scenes.${scene.id}.characters.${char.id}.assetId`,
          severity: "warning",
          message: `El recurso VRM '${char.assetId}' no se encuentra en el manifiesto de assets.`
        });
      }
      for (const att of char.attachments ?? []) {
        if (att.kind === "glb_asset" && att.assetId && !assetIds.has(att.assetId)) {
          issues.push({
            path: `$.scenes.${scene.id}.characters.${char.id}.attachments.${att.id}`,
            severity: "warning",
            message: `El recurso GLB '${att.assetId}' no existe en assets.`
          });
        }
      }
    }
    if (scene.audio?.bgmAssetId && !assetIds.has(scene.audio.bgmAssetId)) {
      issues.push({
        path: `$.scenes.${scene.id}.audio.bgmAssetId`,
        severity: "warning",
        message: `El archivo de audio BGM '${scene.audio.bgmAssetId}' no existe en assets.`
      });
    }
  }

  for (const dlg of p.dialogues ?? []) {
    const nodeIds = new Set(dlg.nodes.map((n) => n.id));
    for (const node of dlg.nodes) {
      if (node.type === "jump" && !nodeIds.has(node.targetNodeId)) {
        issues.push({
          path: `$.dialogues.${dlg.id}.${node.id}`,
          severity: "error",
          message: `El salto apunta a un nodo inexistente: '${node.targetNodeId}'.`
        });
      }
      if (node.type === "branch") {
        if (!nodeIds.has(node.trueNodeId)) {
          issues.push({
            path: `$.dialogues.${dlg.id}.${node.id}.trueNodeId`,
            severity: "error",
            message: `La rama verdadera apunta a un nodo inexistente: '${node.trueNodeId}'.`
          });
        }
        if (node.falseNodeId && !nodeIds.has(node.falseNodeId)) {
          issues.push({
            path: `$.dialogues.${dlg.id}.${node.id}.falseNodeId`,
            severity: "error",
            message: `La rama falsa apunta a un nodo inexistente: '${node.falseNodeId}'.`
          });
        }
      }
      if (node.type === "quest" && !questIds.has(node.questId)) {
        issues.push({
          path: `$.dialogues.${dlg.id}.${node.id}.questId`,
          severity: "error",
          message: `La misión '${node.questId}' no existe en quests.`
        });
      }
      if (node.type === "play_cinematic" && !cinematicIds.has(node.cinematicId)) {
        issues.push({
          path: `$.dialogues.${dlg.id}.${node.id}`,
          severity: "error",
          message: `La cinemática '${node.cinematicId}' no existe.`
        });
      }
      if (node.type === "scene" && !sceneIds.has(node.sceneId)) {
        issues.push({
          path: `$.dialogues.${dlg.id}.${node.id}.sceneId`,
          severity: "error",
          message: `La escena destino '${node.sceneId}' no existe.`
        });
      }
      if (node.type === "choice") {
        for (const ch of node.choices) {
          if (ch.targetNodeId && !nodeIds.has(ch.targetNodeId)) {
            issues.push({
              path: `$.dialogues.${dlg.id}.${node.id}.${ch.id}`,
              severity: "error",
              message: `La opción '${ch.label}' apunta al nodo inexistente '${ch.targetNodeId}'.`
            });
          }
          if (ch.targetCinematicId && !cinematicIds.has(ch.targetCinematicId)) {
            issues.push({
              path: `$.dialogues.${dlg.id}.${node.id}.${ch.id}`,
              severity: "error",
              message: `La opción '${ch.label}' apunta a la cinemática inexistente '${ch.targetCinematicId}'.`
            });
          }
        }
      }
    }
  }

  for (const ev of p.events ?? []) {
    for (const action of ev.actions ?? []) {
      if (action.type === "change_scene" && !sceneIds.has(action.sceneId)) {
        issues.push({
          path: `$.events.${ev.id}.actions`,
          severity: "error",
          message: `La acción change_scene apunta a la escena inexistente '${action.sceneId}'.`
        });
      }
    }
  }

  for (const fsm of p.stateMachines ?? []) {
    const stateIds = new Set(fsm.states.map((s) => s.id));
    if (!stateIds.has(fsm.initialStateId)) {
      issues.push({
        path: `$.stateMachines.${fsm.id}.initialStateId`,
        severity: "error",
        message: `El estado inicial '${fsm.initialStateId}' no existe en la FSM '${fsm.name}'.`
      });
    }
    for (const tr of fsm.transitions) {
      if (tr.fromStateId !== "*" && !stateIds.has(tr.fromStateId)) {
        issues.push({
          path: `$.stateMachines.${fsm.id}.transitions.${tr.id}.fromStateId`,
          severity: "error",
          message: `Transición desde estado inexistente: '${tr.fromStateId}'.`
        });
      }
      if (!stateIds.has(tr.toStateId)) {
        issues.push({
          path: `$.stateMachines.${fsm.id}.transitions.${tr.id}.toStateId`,
          severity: "error",
          message: `Transición hacia estado inexistente: '${tr.toStateId}'.`
        });
      }
    }
  }

  for (const nn of p.neuralBehaviors ?? []) {
    if (nn.backend === "onnx_asset" && (!nn.onnxAssetId || !assetIds.has(nn.onnxAssetId))) {
      issues.push({
        path: `$.neuralBehaviors.${nn.id}.onnxAssetId`,
        severity: "warning",
        message: `El modelo ONNX '${String(nn.onnxAssetId ?? "")}' no se encuentra en assets.`
      });
    }
  }

  return issues;
}
