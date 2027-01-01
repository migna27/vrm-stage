import type { GameAction, VRMStageProject } from "./types.js";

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
  const dialogueIds = new Set((p.dialogues ?? []).map((d) => d.id));
  const cinematicIds = new Set((p.cinematics ?? []).map((c) => c.id));
  const questIds = new Set((p.quests ?? []).map((q) => q.id));
  const itemIds = new Set((p.items ?? []).map((i) => i.id));
  const battleIds = new Set((p.battles ?? []).map((b) => b.id));
  const allPropIds = new Set(
    (p.scenes ?? []).flatMap((s) => (s.props ?? []).map((pr) => pr.id))
  );

  const validateActions = (actions: GameAction[] | undefined, basePath: string) => {
    for (const action of actions ?? []) {
      if (action.type === "change_scene" && !sceneIds.has(action.sceneId)) {
        issues.push({
          path: basePath,
          severity: "error",
          message: `La acción change_scene apunta a la escena inexistente '${action.sceneId}'.`
        });
      }
      if (action.type === "start_dialogue" && !dialogueIds.has(action.dialogueId)) {
        issues.push({
          path: basePath,
          severity: "error",
          message: `La acción start_dialogue apunta al diálogo inexistente '${action.dialogueId}'.`
        });
      }
      if (action.type === "start_battle" && !battleIds.has(action.encounterId)) {
        issues.push({
          path: basePath,
          severity: "error",
          message: `La acción start_battle apunta al encuentro inexistente '${action.encounterId}'.`
        });
      }
      if (action.type === "play_cinematic" && !cinematicIds.has(action.cinematicId)) {
        issues.push({
          path: basePath,
          severity: "error",
          message: `La acción play_cinematic apunta a la cinemática inexistente '${action.cinematicId}'.`
        });
      }
      if (
        (action.type === "start_quest" ||
          action.type === "complete_objective" ||
          action.type === "complete_quest") &&
        !questIds.has(action.questId)
      ) {
        issues.push({
          path: basePath,
          severity: "error",
          message: `La acción ${action.type} apunta a la misión inexistente '${action.questId}'.`
        });
      }
      if (
        (action.type === "give_item" || action.type === "remove_item") &&
        !itemIds.has(action.itemId)
      ) {
        issues.push({
          path: basePath,
          severity: "warning",
          message: `La acción ${action.type} referencia un ítem inexistente: '${action.itemId}'.`
        });
      }
      if (action.type === "set_prop_state" && !allPropIds.has(action.propId)) {
        issues.push({
          path: basePath,
          severity: "warning",
          message: `La acción set_prop_state referencia un objeto 3D inexistente: '${action.propId}'.`
        });
      }
    }
  };

  for (const scene of p.scenes ?? []) {
    const scenePropIds = new Set((scene.props ?? []).map((pr) => pr.id));
    if (
      (p.dialogues?.length ?? 0) > 0 &&
      scene.activeDialogueId &&
      !dialogueIds.has(scene.activeDialogueId)
    ) {
      issues.push({
        path: `$.scenes.${scene.id}.activeDialogueId`,
        severity: "warning",
        message: `El diálogo inicial '${scene.activeDialogueId}' no existe en dialogues.`
      });
    }
    if (scene.environmentAssetId && !assetIds.has(scene.environmentAssetId)) {
      issues.push({
        path: `$.scenes.${scene.id}.environmentAssetId`,
        severity: "warning",
        message: `El escenario GLB '${scene.environmentAssetId}' no existe en assets.`
      });
    }
    if (scene.physics && (!Number.isFinite(scene.physics.stageRadius) || scene.physics.stageRadius <= 0)) {
      issues.push({
        path: `$.scenes.${scene.id}.physics.stageRadius`,
        severity: "warning",
        message: `El radio del escenario debe ser un número positivo.`
      });
    }
    for (const col of scene.physics?.colliders ?? []) {
      const validSize =
        Array.isArray(col.size) &&
        col.size.length === 3 &&
        col.size.every((v) => Number.isFinite(v) && v > 0);
      if (!validSize) {
        issues.push({
          path: `$.scenes.${scene.id}.physics.colliders.${col.id}.size`,
          severity: "warning",
          message: `El colisionador '${col.name}' tiene dimensiones inválidas (deben ser > 0).`
        });
      }
    }
    for (const tr of scene.triggers ?? []) {
      if (!Number.isFinite(tr.radius) || tr.radius <= 0) {
        issues.push({
          path: `$.scenes.${scene.id}.triggers.${tr.id}.radius`,
          severity: "warning",
          message: `El trigger '${tr.name}' tiene un radio inválido (debe ser > 0).`
        });
      }
      if (tr.linkedPropId && !scenePropIds.has(tr.linkedPropId)) {
        issues.push({
          path: `$.scenes.${scene.id}.triggers.${tr.id}.linkedPropId`,
          severity: "warning",
          message: `El trigger '${tr.name}' apunta a un prop 3D inexistente en la escena: '${tr.linkedPropId}'.`
        });
      }
      for (const cond of tr.conditions ?? []) {
        if (cond.variable.startsWith("item:") && !itemIds.has(cond.variable.slice(5))) {
          issues.push({
            path: `$.scenes.${scene.id}.triggers.${tr.id}.conditions`,
            severity: "warning",
            message: `La condición del trigger '${tr.name}' referencia un ítem inexistente: '${cond.variable.slice(5)}'.`
          });
        }
      }
      validateActions(tr.actions, `$.scenes.${scene.id}.triggers.${tr.id}.actions`);
    }
    for (const bm of scene.cameraBookmarks ?? []) {
      if (
        bm.shot.preset === "custom" &&
        (!Array.isArray(bm.shot.position) ||
          bm.shot.position.length !== 3 ||
          !Array.isArray(bm.shot.target) ||
          bm.shot.target.length !== 3)
      ) {
        issues.push({
          path: `$.scenes.${scene.id}.cameraBookmarks.${bm.id}`,
          severity: "warning",
          message: `El marcador de cámara '${bm.name}' (custom) requiere posición y objetivo válidos.`
        });
      }
    }
    for (const prop of scene.props ?? []) {
      if (prop.kind === "glb_asset" && (!prop.assetId || !assetIds.has(prop.assetId))) {
        issues.push({
          path: `$.scenes.${scene.id}.props.${prop.id}.assetId`,
          severity: "warning",
          message: `El recurso GLB '${String(prop.assetId ?? "")}' del objeto '${prop.name}' no existe en assets.`
        });
      }
      const validScale =
        Array.isArray(prop.scale) &&
        prop.scale.length === 3 &&
        prop.scale.every((v) => Number.isFinite(v) && v > 0);
      if (!validScale) {
        issues.push({
          path: `$.scenes.${scene.id}.props.${prop.id}.scale`,
          severity: "warning",
          message: `El objeto '${prop.name}' tiene una escala inválida (debe ser > 0).`
        });
      }
    }
    for (const char of scene.characters ?? []) {
      if (char.assetId !== "builtin:demo-humanoid" && !assetIds.has(char.assetId)) {
        issues.push({
          path: `$.scenes.${scene.id}.characters.${char.id}.assetId`,
          severity: "warning",
          message: `El recurso VRM '${char.assetId}' no se encuentra en el manifiesto de assets.`
        });
      }
      if (char.animation?.startsWith("vrma:")) {
        const vrmaId = char.animation.slice(5);
        if (!assetIds.has(vrmaId)) {
          issues.push({
            path: `$.scenes.${scene.id}.characters.${char.id}.animation`,
            severity: "warning",
            message: `La animación VRMA '${vrmaId}' no existe en assets.`
          });
        }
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
      if (node.type === "item" && !itemIds.has(node.itemId)) {
        issues.push({
          path: `$.dialogues.${dlg.id}.${node.id}.itemId`,
          severity: "warning",
          message: `El ítem '${node.itemId}' no existe en items.`
        });
      }
      if (node.type === "play_cinematic" && !cinematicIds.has(node.cinematicId)) {
        issues.push({
          path: `$.dialogues.${dlg.id}.${node.id}`,
          severity: "error",
          message: `La cinemática '${node.cinematicId}' no existe.`
        });
      }
      if (node.type === "say" && node.voiceAssetId && !assetIds.has(node.voiceAssetId)) {
        issues.push({
          path: `$.dialogues.${dlg.id}.${node.id}.voiceAssetId`,
          severity: "warning",
          message: `El audio de voz '${node.voiceAssetId}' no existe en assets.`
        });
      }
      if (node.type === "prop_state" && !allPropIds.has(node.propId)) {
        issues.push({
          path: `$.dialogues.${dlg.id}.${node.id}.propId`,
          severity: "warning",
          message: `El nodo prop_state referencia un objeto 3D inexistente: '${node.propId}'.`
        });
      }
      if (node.type === "battle" && !battleIds.has(node.encounterId)) {
        issues.push({
          path: `$.dialogues.${dlg.id}.${node.id}.encounterId`,
          severity: "error",
          message: `El nodo battle apunta al encuentro inexistente '${node.encounterId}'.`
        });
      }
      if (node.type === "audio" && node.audioAssetId && !assetIds.has(node.audioAssetId)) {
        issues.push({
          path: `$.dialogues.${dlg.id}.${node.id}.audioAssetId`,
          severity: "warning",
          message: `El archivo de audio '${node.audioAssetId}' no existe en assets.`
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

  for (const cine of p.cinematics ?? []) {
    for (const step of cine.steps ?? []) {
      if (step.type === "video" && step.videoAssetId && !assetIds.has(step.videoAssetId)) {
        issues.push({
          path: `$.cinematics.${cine.id}.${step.id}.videoAssetId`,
          severity: "warning",
          message: `El video '${step.videoAssetId}' no existe en assets.`
        });
      }
      if (step.audioAssetId && !assetIds.has(step.audioAssetId)) {
        issues.push({
          path: `$.cinematics.${cine.id}.${step.id}.audioAssetId`,
          severity: "warning",
          message: `El archivo de audio '${step.audioAssetId}' no existe en assets.`
        });
      }
      if (step.animation?.startsWith("vrma:")) {
        const vrmaId = step.animation.slice(5);
        if (!assetIds.has(vrmaId)) {
          issues.push({
            path: `$.cinematics.${cine.id}.${step.id}.animation`,
            severity: "warning",
            message: `La animación VRMA '${vrmaId}' no existe en assets.`
          });
        }
      }
    }
  }

  for (const ev of p.events ?? []) {
    validateActions(ev.actions, `$.events.${ev.id}.actions`);
  }

  for (const b of p.battles ?? []) {
    if (!Number.isFinite(b.enemyMaxHp) || b.enemyMaxHp <= 0) {
      issues.push({
        path: `$.battles.${b.id}.enemyMaxHp`,
        severity: "warning",
        message: `El encuentro '${b.name}' debe tener enemyMaxHp > 0.`
      });
    }
    if (b.rewardItemId && !itemIds.has(b.rewardItemId)) {
      issues.push({
        path: `$.battles.${b.id}.rewardItemId`,
        severity: "warning",
        message: `El encuentro '${b.name}' referencia una recompensa inexistente: '${b.rewardItemId}'.`
      });
    }
    validateActions(b.onVictoryActions, `$.battles.${b.id}.onVictoryActions`);
    validateActions(b.onDefeatActions, `$.battles.${b.id}.onDefeatActions`);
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

  if (p.gameUi) {
    if (p.gameUi.titleCoverAssetId && !assetIds.has(p.gameUi.titleCoverAssetId)) {
      issues.push({
        path: "$.gameUi.titleCoverAssetId",
        severity: "warning",
        message: `La imagen de portada '${p.gameUi.titleCoverAssetId}' no existe en assets.`
      });
    }
    if (
      p.gameUi.dialogueOpacity !== undefined &&
      (!Number.isFinite(p.gameUi.dialogueOpacity) ||
        p.gameUi.dialogueOpacity < 0.2 ||
        p.gameUi.dialogueOpacity > 1)
    ) {
      issues.push({
        path: "$.gameUi.dialogueOpacity",
        severity: "warning",
        message: `La opacidad del diálogo debe estar entre 0.2 y 1.0.`
      });
    }
  }

  return issues;
}
