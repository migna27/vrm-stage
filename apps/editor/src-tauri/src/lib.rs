use serde::Deserialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;

#[derive(Deserialize)]
struct ExportAssetPayload {
    name: String,
    bytes: Vec<u8>,
}

fn copy_dir_recursive(src: &Path, dst: &Path) -> Result<(), String> {
    if !src.exists() {
        return Ok(());
    }
    fs::create_dir_all(dst).map_err(|e| e.to_string())?;
    for entry in fs::read_dir(src).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let file_name = entry.file_name();
        let name_str = file_name.to_string_lossy();
        if name_str == ".gitkeep" || name_str == "standalone-template.html" {
            continue;
        }
        let path = entry.path();
        let target = dst.join(file_name);
        if path.is_dir() {
            copy_dir_recursive(&path, &target)?;
        } else {
            fs::copy(&path, &target).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

fn resolve_player_runtime_dir(app: &AppHandle) -> Option<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(res_dir) = app.path().resource_dir() {
        candidates.push(res_dir.join("player-runtime"));
    }
    candidates.push(PathBuf::from("resources/player-runtime"));
    candidates.push(PathBuf::from("../../player/dist"));
    candidates.push(PathBuf::from("../player/dist"));

    for candidate in candidates {
        if candidate.join("index.html").exists() || candidate.join("standalone-template.html").exists() {
            return Some(candidate);
        }
    }
    None
}

fn sanitize_folder_name(project_name: &str) -> String {
    let safe_name: String = project_name
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || c == '-' || c == '_' {
                c
            } else {
                '_'
            }
        })
        .collect();
    if safe_name.is_empty() {
        "VRMStageExport".to_string()
    } else {
        safe_name
    }
}

#[tauri::command]
fn save_project_json(
    app: AppHandle,
    suggested_name: String,
    json_content: String,
) -> Result<String, String> {
    let picked = app
        .dialog()
        .file()
        .set_file_name(&suggested_name)
        .add_filter("VRMStage Project", &["json"])
        .blocking_save_file();

    let path = match picked {
        Some(p) => p.into_path().map_err(|e| e.to_string())?,
        None => return Err("Guardado cancelado por el usuario.".to_string()),
    };

    fs::write(&path, json_content).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
fn load_project_json(app: AppHandle) -> Result<String, String> {
    let picked = app
        .dialog()
        .file()
        .add_filter("VRMStage Project", &["json"])
        .blocking_pick_file();

    let path = match picked {
        Some(p) => p.into_path().map_err(|e| e.to_string())?,
        None => return Err("Apertura cancelada por el usuario.".to_string()),
    };

    fs::read_to_string(&path).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_binary_file(
    app: AppHandle,
    suggested_name: String,
    bytes: Vec<u8>,
) -> Result<String, String> {
    let picked = app
        .dialog()
        .file()
        .set_file_name(&suggested_name)
        .blocking_save_file();

    let path = match picked {
        Some(p) => p.into_path().map_err(|e| e.to_string())?,
        None => return Err("Guardado cancelado por el usuario.".to_string()),
    };

    fs::write(&path, bytes).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
fn read_standalone_player_template(app: AppHandle) -> Result<String, String> {
    let runtime_dir = resolve_player_runtime_dir(&app)
        .ok_or_else(|| "No se encontró el runtime del reproductor empaquetado.".to_string())?;
    let template_path = runtime_dir.join("standalone-template.html");
    if !template_path.exists() {
        return Err("No se encontró standalone-template.html en player-runtime.".to_string());
    }
    fs::read_to_string(&template_path).map_err(|e| e.to_string())
}

#[tauri::command]
fn export_playable_project(
    app: AppHandle,
    project_name: String,
    project_json: String,
    assets: Vec<ExportAssetPayload>,
    standalone_html: Option<String>,
    bat_launcher: Option<String>,
    sh_launcher: Option<String>,
    launcher_readme: Option<String>,
) -> Result<String, String> {
    let picked = app.dialog().file().blocking_pick_folder();
    let base_dir = match picked {
        Some(p) => p.into_path().map_err(|e| e.to_string())?,
        None => return Err("Exportación cancelada por el usuario.".to_string()),
    };

    let out_dir = base_dir.join(sanitize_folder_name(&project_name));
    let assets_dir = out_dir.join("assets");
    fs::create_dir_all(&assets_dir).map_err(|e| e.to_string())?;

    // Copy bundled playable runtime from Tauri resource_dir (works both in installed builds and dev)
    if let Some(runtime_dir) = resolve_player_runtime_dir(&app) {
        copy_dir_recursive(&runtime_dir, &out_dir)?;
    }

    fs::write(out_dir.join("project.vrmproj.json"), &project_json).map_err(|e| e.to_string())?;

    if let Some(html) = standalone_html {
        fs::write(out_dir.join("Jugar-Offline.html"), html).map_err(|e| e.to_string())?;
    }
    if let Some(bat) = bat_launcher {
        fs::write(out_dir.join("Jugar-Windows.bat"), bat).map_err(|e| e.to_string())?;
    }
    if let Some(sh) = sh_launcher {
        let sh_path = out_dir.join("jugar-mac-linux.sh");
        fs::write(&sh_path, sh).map_err(|e| e.to_string())?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            if let Ok(meta) = fs::metadata(&sh_path) {
                let mut perms = meta.permissions();
                perms.set_mode(0o755);
                let _ = fs::set_permissions(&sh_path, perms);
            }
        }
    }
    if let Some(readme) = launcher_readme {
        fs::write(out_dir.join("LEEME.txt"), readme).map_err(|e| e.to_string())?;
    }

    for asset in assets {
        let safe_asset_name = PathBuf::from(&asset.name)
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| "asset.bin".to_string());
        fs::write(assets_dir.join(safe_asset_name), asset.bytes).map_err(|e| e.to_string())?;
    }

    Ok(out_dir.to_string_lossy().to_string())
}

#[tauri::command]
fn open_path_in_explorer(path: String) -> Result<(), String> {
    let target = PathBuf::from(&path);
    if !target.exists() {
        return Err(format!("La ruta no existe: {path}"));
    }

    #[cfg(target_os = "windows")]
    let status = Command::new("explorer").arg(&path).status();

    #[cfg(target_os = "macos")]
    let status = Command::new("open").arg(&path).status();

    #[cfg(all(unix, not(target_os = "macos")))]
    let status = Command::new("xdg-open").arg(&path).status();

    status
        .map_err(|e| format!("No se pudo abrir el explorador: {e}"))
        .and_then(|s| {
            if s.success() {
                Ok(())
            } else {
                Err(format!("El explorador devolvió código de salida: {s}"))
            }
        })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            #[cfg(desktop)]
            app.handle()
                .plugin(tauri_plugin_updater::Builder::new().build())?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            save_project_json,
            load_project_json,
            save_binary_file,
            read_standalone_player_template,
            export_playable_project,
            open_path_in_explorer
        ])
        .run(tauri::generate_context!())
        .expect("error while running VRMStage desktop application");
}
