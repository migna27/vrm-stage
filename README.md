# VRMStage

**VRMStage** es un motor de videojuegos 3D de escritorio enfocado en personajes **VRM**, diseñado para ser tan sencillo de usar como crear una novela visual e incluir un **Editor de Personajes** que va más allá de VRoid.

## Capacidades

### Fase 1 — Estudio VRM, Shaders, Físicas y Cinemáticas
- **Editor de Personajes VRM & Biblioteca de Recursos**:
  - Importa avatares `.vrm` (VRM 0.x y 1.0), accesorios/escenarios `.glb`/`.gltf`, animaciones `.vrma`, videos `.webm/.mp4`, texturas y modelos `.onnx` por *drag & drop* o selector nativo.
  - **Acoplamiento a cualquier hueso VRM (*Bone Attachments*)**: adjunta accesorios `.glb`, primitivas estilizadas (halo, espada, alas, cuernos, orejas, visor, orbe, capa), **emisores de partículas** o **luces dinámicas** directamente a 20 huesos estándar (`head`, `chest`, `leftHand`, `rightHand`, `hips`, etc.).
  - **Expresiones VRM y Presets**: ajusta *blendshapes* en vivo y guarda presets propios.
  - **Shaders y Materiales**: shaders estilizados (*Original MToon*, *Rim Glow*, *Holograma*, *Neón/Emisivo*, *Cristal*, *Toon*) o editor de **Custom GLSL** en vivo.
- **Sistema de Físicas**:
  - Control global de **VRM SpringBones** (viento y gravedad).
  - **Física secundaria de resorte** activable en cualquier accesorio acoplado a un hueso.
  - `IPhysicsWorld` extensible con gravedad y colisiones del escenario.
- **Iluminación, Escenarios 3D y Efectos**:
  - Cielo atmosférico procedural (resplandor de horizonte, halo solar/lunar y estrellas nocturnas).
  - **4 escenarios base 3D estilizados** en 1 clic: *Plaza Cyber*, *Jardín Torii*, *Estudio Foto* y *Grilla Mínima*.
  - Auto-optimización, apoyo en `y = 0` y normalización de escala para escenarios `.glb` con reporte de mallas y triángulos.
  - Iluminación de 3 puntos (*Key* con sombras + *Fill* + *Rim* anime) + luces dinámicas + 5 presets + post-procesado GPU (*Bloom*).
- **Controladores, Cinemáticas Encadenadas y Diálogos Híbridos**:
  - Modo *Escenario VN* y modo *Exploración 3ª Persona* (WASD + Shift + Espacio).
  - Secuenciador de cinemáticas por pasos (animación/expresión + cámara + efecto + diálogo + video + grabación `.webm`).
  - Editor híbrido: **Bloques Visuales ↔ Script DSL ↔ JSON**.

### Fase 2 — Lógica de Juego, Misiones, Eventos, FSM e IA Neuronal
- **Variables, Condiciones, Misiones y Eventos (`QuestEventSystem`)**:
  - Variables tipadas (`string | number | boolean`) con vista inicial y en vivo.
  - Misiones con objetivos manuales o **auto-completables ligados a variables** y recompensas automáticas.
  - Reglas de eventos con disparadores (`on_scene_start`, `on_variable_change`, `on_proximity`, `on_dialogue_end`, `on_quest_completed`, `on_fsm_state`, `manual`), condiciones y acciones con botón **Probar**.
  - Nodos de juego integrados en Diálogos y DSL (`@set`, `@add`, `@if ... goto ... else ...`, `@quest start|objective|complete`) y decisiones condicionales.
  - **Quest Tracker HUD** y notificaciones de juego integrados en el Editor (`Jugar VN`) y en `apps/player`.
- **Máquinas de Estado Pre-hechas (FSM)**:
  - 5 plantillas listas en 1 clic: *NPC Amigable*, *Patrulla Guardia*, *Compañero Seguidor*, *Artista Escenario* e *Híbrido Neuronal*.
  - Simulación en vivo con preservación de posición de NPCs y botón de reinicio.
- **Redes Neuronales Pequeñas (`NeuralBehaviorRuntime`)**:
  - **MLP integrado** sin archivos externos (3 personalidades: *Compañero Curioso*, *NPC Tímido*, *Artista Energético*).
  - **Soporte `.onnx` real** vía `onnxruntime-web` (WebGPU con fallback WASM, carga diferida/lazy) con ejemplo PyTorch → ONNX incluido.
  - **Telemetría en vivo** con vector sensorial (6 entradas), barras de probabilidad de acciones y latencia en `ms`.

### Escritorio y Exportación
- **Tauri v2 (`apps/editor/src-tauri`)** + runtime jugable independiente (**`apps/player`**).

## Desarrollo rápido

```bash
pnpm install
pnpm test
pnpm dev          # Editor en navegador (desarrollo rápido)
pnpm tauri:dev    # Aplicación de escritorio nativa Tauri v2
pnpm build        # Compilar paquetes, editor y player jugable
```
