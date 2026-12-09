/*
 * The app was called VibeCheck, with the identifier `com.vibecheck`. Its
 * folders are named after the identifier, so the first start as Hedon
 * (`com.hedon`) moves them across:
 *
 * - settings (Tauri's app config dir): Config.json, ToyConfigs, and
 *   whatever apps built on Hedon keep there
 *   - Linux: ~/.config/com.vibecheck
 *   - Windows: %APPDATA%\com.vibecheck
 * - data (app data dir): Linux ~/.local/share/com.vibecheck (logs, the
 *   webview's data); on Windows this is the settings folder above
 * - local data (app local data dir): Windows %LOCALAPPDATA%\com.vibecheck
 *   (logs, WebView2's data); on Linux the data folder above
 *
 * Each is moved only when the old folder exists and the new one doesn't, so
 * it happens once and never overwrites anything. A folder that can't be
 * renamed (e.g. on another drive, or files held open by a VibeCheck that's
 * still running on Windows) is copied instead, and the old one deleted as
 * far as it can be.
 *
 * Runs before anything else, logging included, so it returns what it did
 * for the caller to log once the log is open.
 */

use std::{
    fs, io,
    path::{Path, PathBuf},
};

/// The identifier the app had before, and the one it has now
pub const OLD_IDENTIFIER: &str = "com.vibecheck";
pub const NEW_IDENTIFIER: &str = "com.hedon";

/// Moves the old folders to the new identifier's, when `identifier` is the
/// new one. Returns a line for the log for each folder moved, copied or
/// failed.
pub fn move_old_folders(identifier: &str) -> Vec<String> {
    if identifier != NEW_IDENTIFIER {
        return Vec::new();
    }
    let Some(dirs) = directories::BaseDirs::new() else {
        return vec!["Renamed folders: couldn't find the user's folders".into()];
    };
    let mut bases = vec![
        dirs.config_dir().to_path_buf(),
        dirs.data_dir().to_path_buf(),
        dirs.data_local_dir().to_path_buf(),
    ];
    // On Windows config and data are the same folder; on Linux data and
    // local data are
    bases.dedup();
    bases
        .iter()
        .filter_map(|base| move_folder(&base.join(OLD_IDENTIFIER), &base.join(NEW_IDENTIFIER)))
        .collect()
}

/// Moves `old` to `new` if `old` exists and `new` doesn't. Returns a line
/// for the log, or None when there was nothing to do.
fn move_folder(old: &Path, new: &Path) -> Option<String> {
    if !old.is_dir() || new.exists() {
        return None;
    }
    if fs::rename(old, new).is_ok() {
        return Some(format!(
            "Renamed folders: moved {} to {}",
            old.display(),
            new.display()
        ));
    }
    // Another drive, or something in it is open: copy, then remove what can be
    match copy_dir(old, new) {
        Ok(()) => {
            let removed = fs::remove_dir_all(old).is_ok();
            Some(format!(
                "Renamed folders: copied {} to {}{}",
                old.display(),
                new.display(),
                if removed {
                    ""
                } else {
                    " (some of the old folder couldn't be removed)"
                }
            ))
        }
        Err(e) => {
            // Half a copy is worse than none: the next start tries again
            let _ = fs::remove_dir_all(new);
            Some(format!(
                "Renamed folders: couldn't move {} to {}: {e}",
                old.display(),
                new.display()
            ))
        }
    }
}

/// Copies the folder `from` into a new folder `to`, with everything in it.
/// Files that can't be read (held open with no sharing, e.g. a running
/// webview's) are skipped, except in the settings folder's own files, which
/// are small and never held open.
fn copy_dir(from: &Path, to: &Path) -> io::Result<()> {
    fs::create_dir_all(to)?;
    for entry in fs::read_dir(from)? {
        let entry = entry?;
        let path: PathBuf = entry.path();
        let target = to.join(entry.file_name());
        if entry.file_type()?.is_dir() {
            copy_dir(&path, &target)?;
        } else if let Err(e) = fs::copy(&path, &target) {
            if is_settings_file(&path) {
                return Err(e);
            }
        }
    }
    Ok(())
}

/// Settings files (.json), which must come across, unlike logs and caches
fn is_settings_file(path: &Path) -> bool {
    path.extension().is_some_and(|ext| ext == "json")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "hedon-renamed-folders-{name}-{}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn moves_the_old_folder_with_everything_in_it() {
        let base = temp("move");
        let old = base.join(OLD_IDENTIFIER);
        fs::create_dir_all(old.join("ToyConfigs")).unwrap();
        fs::write(old.join("Config.json"), "{}").unwrap();
        fs::write(old.join("ToyConfigs").join("Lush.json"), "{}").unwrap();
        let new = base.join(NEW_IDENTIFIER);

        let line = move_folder(&old, &new).unwrap();
        assert!(line.contains("moved"), "{line}");
        assert!(!old.exists());
        assert_eq!(fs::read_to_string(new.join("Config.json")).unwrap(), "{}");
        assert!(new.join("ToyConfigs").join("Lush.json").is_file());
        let _ = fs::remove_dir_all(base);
    }

    #[test]
    fn leaves_both_alone_when_the_new_folder_exists() {
        let base = temp("both");
        let old = base.join(OLD_IDENTIFIER);
        let new = base.join(NEW_IDENTIFIER);
        fs::create_dir_all(&old).unwrap();
        fs::write(old.join("Config.json"), "old").unwrap();
        fs::create_dir_all(&new).unwrap();
        fs::write(new.join("Config.json"), "new").unwrap();

        assert!(move_folder(&old, &new).is_none());
        assert_eq!(fs::read_to_string(old.join("Config.json")).unwrap(), "old");
        assert_eq!(fs::read_to_string(new.join("Config.json")).unwrap(), "new");
        let _ = fs::remove_dir_all(base);
    }

    #[test]
    fn nothing_to_do_without_an_old_folder() {
        let base = temp("none");
        assert!(move_folder(&base.join(OLD_IDENTIFIER), &base.join(NEW_IDENTIFIER)).is_none());
        assert!(!base.join(NEW_IDENTIFIER).exists());
        let _ = fs::remove_dir_all(base);
    }

    #[test]
    fn copies_a_whole_tree() {
        let base = temp("copy");
        let from = base.join("from");
        fs::create_dir_all(from.join("a").join("b")).unwrap();
        fs::write(from.join("a").join("b").join("Pro.json"), "x").unwrap();
        copy_dir(&from, &base.join("to")).unwrap();
        assert_eq!(
            fs::read_to_string(base.join("to").join("a").join("b").join("Pro.json")).unwrap(),
            "x"
        );
        let _ = fs::remove_dir_all(base);
    }

    #[test]
    fn only_the_new_identifier_moves_anything() {
        assert!(move_old_folders("com.someone.else").is_empty());
    }
}
