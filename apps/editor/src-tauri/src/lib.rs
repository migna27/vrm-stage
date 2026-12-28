use serde::Deserialize;
use std::fs;
use std::path::PathBuf;
use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;

#[derive(Deserialize)]
struct ExportAssetPayload {
    name: String,
    bytes: Vec<u8>,
}

fn copy_dir_recursive(src: &PathBuf, dst: &PathBuf) -> Result<(), String> {
    if !src.exists() {
        return Ok(());
    }
    fs::create_dir_all(dst).map_err(|e| e.to_string())?;
    for entry in fs::read_dir(src).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let path = entry.path();
        let target = dst.join(entry.file_name());
        if path.is_dir() {
            copy_dir_recursive(&path, &target)?;
        } else {
            fs::copy(&path, &target).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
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
fn export_playable_project(
    app: AppHandle,
    project_name: String,
    project_json: String,
    assets: Vec<ExportAssetPayload>,
) -> Result<String, String> {
    let picked = app.dialog().file().blocking_pick_folder();
    let base_dir = match picked {
        Some(p) => p.into_path().map_err(|e| e.to_string())?,
        None => return Err("Exportación cancelada por el usuario.".to_string()),
    };

    let safe_name: String = project_name
        .chars()
        .map(|c| if c.is_alphanumeric() || c == '-' || c == '_' { c } else { '_' })
        .collect();
    let out_dir = base_dir.join(if safe_name.is_empty() {
        "VRMStageExport".to_string()
    } else {
        safe_name
    });
    let assets_dir = out_dir.join("assets");
    fs::create_dir_all(&assets_dir).map_err(|e| e.to_string())?;

    // If apps/player/dist exists nearby during dev, bundle the playable runtime automatically
    let dev_player_dist = PathBuf::from("../player/dist");
    if dev_player_dist.exists() {
        copy_dir_recursive(&dev_player_dist, &out_dir)?;
    }

    fs::write(out_dir.join("project.vrmproj.json"), project_json).map_err(|e| e.to_string())?;

    for asset in assets {
        let safe_asset_name = PathBuf::from(&asset.name)
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| "asset.bin".to_string());
        fs::write(assets_dir.join(safe_asset_name), asset.bytes).map_err(|e| e.to_string())?;
    }

    Ok(out_dir.to_string_lossy().to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            save_project_json,
            load_project_json,
            save_binary_file,
            export_playable_project
        ])
        .run(tauri::generate_context!())
        .expect("error while running VRMStage desktop application");
}
