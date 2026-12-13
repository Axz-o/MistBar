use serde::{Deserialize, Serialize};
use std::path::{Component, Path, PathBuf};
use std::time::UNIX_EPOCH;
use tauri::{AppHandle, Manager};

#[derive(Serialize)]
pub struct FileEntry {
    name: String,
    size: u64,
    modified: u64,
}

#[derive(Serialize)]
pub struct FolderListing {
    root: String,
    files: Vec<FileEntry>,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct Move {
    from: String,
    to: String,
}

fn resolve_root(app: &AppHandle, folder: &str) -> Result<PathBuf, String> {
    let root = match folder.to_lowercase().as_str() {
        "downloads" => app.path().download_dir().map_err(|e| e.to_string())?,
        "desktop" => app.path().desktop_dir().map_err(|e| e.to_string())?,
        "documents" => app.path().document_dir().map_err(|e| e.to_string())?,
        _ => PathBuf::from(folder),
    };
    if !root.is_dir() {
        return Err(format!("Folder not found: {}", root.display()));
    }
    Ok(root)
}

fn safe_relative(rel: &str) -> Result<PathBuf, String> {
    let path = Path::new(rel);
    if path.is_absolute() || path.components().any(|c| !matches!(c, Component::Normal(_))) {
        return Err(format!("Path outside the folder: {}", rel));
    }
    Ok(path.to_path_buf())
}

#[tauri::command]
pub fn list_folder(app: AppHandle, folder: String) -> Result<FolderListing, String> {
    let root = resolve_root(&app, &folder)?;
    let mut files = Vec::new();
    for entry in std::fs::read_dir(&root).map_err(|e| e.to_string())?.flatten() {
        let Ok(meta) = entry.metadata() else { continue };
        if !meta.is_file() {
            continue;
        }
        let modified = meta
            .modified()
            .ok()
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_secs())
            .unwrap_or(0);
        files.push(FileEntry { name: entry.file_name().to_string_lossy().into_owned(), size: meta.len(), modified });
        if files.len() >= 5000 {
            break;
        }
    }
    Ok(FolderListing { root: root.to_string_lossy().into_owned(), files })
}

fn run_moves(root: &Path, moves: &[Move]) -> Result<Vec<Move>, String> {
    let mut done = Vec::new();
    for m in moves {
        let from = root.join(safe_relative(&m.from)?);
        let to = root.join(safe_relative(&m.to)?);
        if !from.is_file() || to.exists() {
            continue;
        }
        if let Some(parent) = to.parent() {
            std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        std::fs::rename(&from, &to).map_err(|e| e.to_string())?;
        done.push(m.clone());
    }
    Ok(done)
}

#[tauri::command]
pub fn apply_moves(app: AppHandle, folder: String, moves: Vec<Move>) -> Result<Vec<Move>, String> {
    let root = resolve_root(&app, &folder)?;
    run_moves(&root, &moves)
}

#[tauri::command]
pub fn undo_moves(app: AppHandle, folder: String, moves: Vec<Move>) -> Result<Vec<Move>, String> {
    let root = resolve_root(&app, &folder)?;
    let reversed: Vec<Move> = moves.iter().rev().map(|m| Move { from: m.to.clone(), to: m.from.clone() }).collect();
    run_moves(&root, &reversed)
}
