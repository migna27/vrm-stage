# VRMStage

**VRMStage** es un motor de videojuegos 3D de escritorio enfocado en personajes **VRM**, diseñado para crear novelas visuales y experiencias en 3ª persona con un editor de personajes, escenas, lógica y cinemáticas todo en uno.

## Características principales

- **Estudio de Personajes VRM**:
  - Importa avatares `.vrm` (0.x y 1.0), props/escenarios `.glb`/`.gltf`, animaciones `.vrma`, audio `.mp3/.wav/.ogg/.m4a`, video `.webm/.mp4`, texturas y modelos `.onnx`.
  - **Bone Attachments**: acopla accesorios `.glb`, primitivas estilizadas, partículas o luces dinámicas a 20 huesos estándar del esqueleto VRM.
  - **Estudio de Poses y Expresiones**: 6 presets de pose, ajuste de 11 huesos en vivo, *blendshapes*, presets faciales personalizados y **lip-sync por amplitud de audio**.
  - **Shaders y Físicas**: *Original MToon*, *Rim Glow*, *Holograma*, *Neón*, *Cristal*, *Toon* y editor **Custom GLSL**, más *SpringBones* globales y física secundaria en accesorios.
- **Escenas, Iluminación y Editor 3D**:
  - 4 escenarios base estilizados (*Plaza Cyber*, *Jardín Torii*, *Estudio Foto*, *Grilla Mínima*), cielo procedural, iluminación de 3 puntos, luces dinámicas, *Bloom* y colisionadores wireframe 3D.
  - **Gizmos 3D** (`W` Mover, `E` Rotar, `R` Escalar), **multi-escena** con transiciones (`@scene`), **Undo/Redo** (`Ctrl+Z` / `Ctrl+Shift+Z`), **paleta de comandos** (`Ctrl+K`) y **autoguardado** del editor.
  - **4 plantillas de proyecto** listas para empezar en 1 clic.
- **Narrativa, Cinemáticas y Audio**:
  - Editor híbrido sincronizado: **Bloques Visuales ↔ Grafo Visual ↔ Script DSL ↔ JSON**.
  - Modo **Novela Visual** con *Auto*, *Skip*, *Historial (Backlog)*, atajos de teclado (`Espacio`/`Enter`, `1`–`9`, `Esc`) y **4 ranuras de guardado**.
  - Modo **3ª Persona** con teclado (`WASD` + `Shift` + `Espacio`), **Gamepad** y **controles táctiles**.
  - Secuenciador de cinemáticas por pasos con grabación a `.webm`.
  - Audio WebAudio con 4 pistas BGM procedurales, pistas importadas, 7 SFX y *voice blips* (`@bgm`, `@sfx`).
- **Lógica de Juego e IA**:
  - Variables tipadas, misiones con objetivos auto-completables, reglas de eventos y *Quest Tracker HUD*.
  - **FSM** pre-hechas (5 plantillas) con grafo visual en vivo y **redes neuronales** (MLP integrado + soporte `.onnx` vía `onnxruntime-web`).
- **Exportación de Juegos**:
  - **HTML Único (`.html`)**: juego offline autocontenido con motor, proyecto y assets embebidos en base64.
  - **Paquete Web / itch.io (`.zip`)**: `index.html`, `project.vrmproj.json`, `assets/` y lanzadores para Windows, macOS y Linux.
  - **Carpeta Jugable (Escritorio)**: bundle completo con runtime integrado, `Jugar-Offline.html` y diagnóstico previo (`validateProject`).
- **App de Escritorio y Actualizaciones Automáticas**:
  - Construida con **Tauri v2** para Linux (`.deb`/`.AppImage`), Windows (`.exe`/`.msi`) y macOS (`.dmg`).
  - Auto-updater firmado (**Ed25519**) conectado a [GitHub Releases](https://github.com/migna27/vrm-stage/releases) (`latest.json`) para actualizar sin entrar al repositorio.

## Catálogo de Presets Libres

Disponible dentro del editor en `Recursos → Presets Libres` (15 recursos con filtro y aplicación en 1 clic):

| Categoría | Recursos | Licencias | Fuente |
|---|---|---|---|
| **Avatares `.VRM` (3)** | Seed-san, VRM 1.0 Sample, Sendagaya Shibu | `VRM Public License 1.0`, `MIT`, `CC0-1.0` | VirtualCast, pixiv Inc., VRoid CC0 |
| **Animaciones `.VRMA` (6)** | Demo Oficial (offline), Relax, Goodbye, Clapping, Jump, Thinking | `MIT` | pixiv Inc., tk256ailab |
| **Props / Escenarios `.GLB` (6)** | Lantern, SciFiHelmet, BoomBox, WaterBottle, ChairDamaskPurplegold, Fox | `CC0-1.0`, `CC-BY-4.0` | Khronos `glTF-Sample-Assets` |

## Estructura del Repositorio

```text
apps/
  editor/            # Estudio VRMStage (React + Vite + Tauri v2)
  player/            # Runtime jugable independiente (dist y singlefile)
packages/
  project-schema/    # Tipos, validación, DSL VRMStory, plantillas y presets
  engine-core/       # Motor Three.js/VRM, audio, físicas, FSM, IA y guardado
scripts/
  prepare-player-runtime.mjs
```

## Desarrollo

```bash
pnpm install
pnpm dev          # Editor en navegador
pnpm dev:player   # Runtime jugable independiente
pnpm typecheck    # Verificación de tipos
pnpm test         # Tests unitarios (Vitest)
pnpm build        # Compilar paquetes, runtimes del player y editor
pnpm tauri:dev    # App de escritorio Tauri v2
pnpm tauri:build  # Generar instaladores nativos
```

## Publicar una Release (Auto-Update)

1. Actualiza `version` en:
   - `apps/editor/package.json`
   - `apps/editor/src-tauri/tauri.conf.json`
   - `apps/editor/src-tauri/Cargo.toml`
2. Crea y empuja un tag `v*`:
   ```bash
   git tag -a v0.2.0 -m "VRMStage v0.2.0"
   git push origin v0.2.0
   ```
3. GitHub Actions (`build-desktop.yml`) compila y firma los instaladores para Linux, Windows y macOS con `TAURI_SIGNING_PRIVATE_KEY`, publica el release y genera `latest.json`.
