/*
 * Clears the webview's data once, after updating from a version that cleared
 * it on every update.
 *
 * The webview keeps its cache and local storage in the app's local data
 * folder (Tauri's app_local_data_dir):
 * - Linux: ~/.local/share/com.vibecheck (WebKitGTK cache and storage)
 * - Windows: %LOCALAPPDATA%\com.vibecheck (WebView2's EBWebView folder)
 *
 * 0.6.5 to 0.7.33 deleted that data whenever the version changed, and could
 * leave half of it, which the webview then ran on. Nothing needs it cleared:
 * the frontend's files are named after their content, and every setting is
 * in Config.json in the config folder. So it's no longer done, except this
 * last time, so nobody keeps half of it. Those versions wrote VERSION_FILE,
 * which is how it's known they ran here; it goes with the data.
 *
 * Everything in the folder goes, except the log folder (KEEP). Anything else
 * VibeCheck ever stores there must be added to KEEP.
 *
 * It's all or nothing: everything is first moved aside, and only then
 * deleted; if something can't be moved, what was is put back, the old data is
 * used, and the next start tries again. On Windows that's while WebView2's
 * processes still use it, for example those of the version that was just
 * replaced: they're given WAIT_FOR_WEBVIEW to close.
 *
 * Only the running VibeCheck may do this (plugin() comes after the
 * single-instance plugin, which ends a second one): another process would
 * take the data from under its window.
 *
 * Failures are logged and ignored: this must never stop the app starting.
 */

use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::thread;
use std::time::{Duration, Instant};

use log::{info, warn};
use tauri::plugin::{Builder, TauriPlugin};
use tauri::Wry;

/// Written by the versions that cleared the data on every update
const VERSION_FILE: &str = "vibecheck-version";

/// VibeCheck's own entries in the folder, never deleted. The log is already
/// open when this runs, and its old session's log is what a bug report needs
/// after an update.
const KEEP: &[&str] = &[crate::util::log_file::LOG_FOLDER];

/// Where the data is moved before it's deleted, in the same folder
const ASIDE: &str = "webview-old";

/// WebView2 holds this open (shared with nobody) while it uses the data
const WEBVIEW2_LOCK: &str = "EBWebView/lockfile";

/// How long to wait for WebView2's processes to close, and how often to look
const WAIT_FOR_WEBVIEW: Duration = Duration::from_secs(3);
const LOOK_EVERY: Duration = Duration::from_millis(200);

/// Clears the webview's data if a version that cleared it on every update ran
/// last. Register it after the single-instance plugin (see the top of this
/// file). Plugins start before any window is created.
pub fn plugin() -> TauriPlugin<Wry> {
    Builder::new("webview-data")
        .setup(|app, _| {
            clear_one_last_time(&app.config().identifier);
            Ok(())
        })
        .build()
}

fn clear_one_last_time(identifier: &str) {
    let Some(dir) = webview_data_dir(identifier) else {
        warn!("Couldn't find the webview data folder");
        return;
    };
    let deadline = Instant::now() + WAIT_FOR_WEBVIEW;
    loop {
        match clear_if_marked(&dir) {
            Ok(true) => info!("Cleared the webview's data in {}", dir.display()),
            Ok(false) => {}
            Err(_) if Instant::now() < deadline => {
                thread::sleep(LOOK_EVERY);
                continue;
            }
            Err(e) => warn!(
                "Couldn't clear the webview's data in {} (left as it was; the next start tries again): {}",
                dir.display(),
                e
            ),
        }
        break;
    }
    delete_aside(&dir);
}

/// The folder Tauri gives the webview: the app's local data folder
fn webview_data_dir(identifier: &str) -> Option<PathBuf> {
    directories::BaseDirs::new().map(|dirs| dirs.data_local_dir().join(identifier))
}

/// If VERSION_FILE is in `dir`, moves everything but KEEP aside, that file
/// last. Returns whether it did. On an error nothing has changed.
fn clear_if_marked(dir: &Path) -> std::io::Result<bool> {
    if !dir.join(VERSION_FILE).is_file() {
        return Ok(false);
    }
    // A stale lock file can be removed; one in use can't
    match fs::remove_file(dir.join(WEBVIEW2_LOCK)) {
        Err(e) if !matches!(e.kind(), ErrorKind::NotFound | ErrorKind::NotADirectory) => {
            return Err(e);
        }
        _ => {}
    }
    let mut names = Vec::new();
    for entry in fs::read_dir(dir)? {
        let name = entry?.file_name();
        if name != ASIDE && name != VERSION_FILE && !KEEP.iter().any(|keep| name == *keep) {
            names.push(name);
        }
    }
    // Last: while it's there, the next start tries again
    names.push(VERSION_FILE.into());

    // A folder of its own each time: an earlier one may not be deletable
    let aside = new_folder(&dir.join(ASIDE))?;
    let mut moved = Vec::new();
    for name in &names {
        if let Err(e) = fs::rename(dir.join(name), aside.join(name)) {
            for name in moved {
                if let Err(e) = fs::rename(aside.join(name), dir.join(name)) {
                    warn!("Couldn't put back the webview's data: {}", e);
                }
            }
            return Err(e);
        }
        moved.push(name);
    }
    Ok(true)
}

/// Makes the first of `parent`/0, 1, 2… that doesn't exist.
fn new_folder(parent: &Path) -> std::io::Result<PathBuf> {
    fs::create_dir_all(parent)?;
    let mut n = 0u32;
    loop {
        let folder = parent.join(n.to_string());
        match fs::create_dir(&folder) {
            Ok(()) => return Ok(folder),
            Err(e) if e.kind() == ErrorKind::AlreadyExists => n += 1,
            Err(e) => return Err(e),
        }
    }
}

/// Deletes what was moved aside, on a thread of its own: nothing uses it.
/// What's left is tried again at the next start.
fn delete_aside(dir: &Path) {
    let aside = dir.join(ASIDE);
    if !aside.exists() {
        return;
    }
    let _ = thread::Builder::new()
        .name("webview-data".into())
        .spawn(move || {
            if let Err(e) = fs::remove_dir_all(&aside) {
                warn!("Couldn't delete the old webview data yet: {}", e);
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn scratch(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "vibecheck-test-webview-{}-{}",
            name,
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    /// As left by a version that cleared on every update
    fn marked(name: &str) -> PathBuf {
        let dir = scratch(name);
        fs::write(dir.join(VERSION_FILE), "0.7.33").unwrap();
        dir
    }

    /// What's in `dir`, in order
    fn names(dir: &Path) -> Vec<String> {
        let mut names: Vec<_> = fs::read_dir(dir)
            .unwrap()
            .map(|e| e.unwrap().file_name().into_string().unwrap())
            .collect();
        names.sort();
        names
    }

    #[test]
    fn it_clears_once_and_never_again() {
        let dir = marked("once");
        fs::create_dir_all(dir.join("WebKitCache/Version 16")).unwrap();
        fs::create_dir_all(dir.join("EBWebView/Default")).unwrap();
        fs::write(dir.join("cookies"), "").unwrap();
        assert!(clear_if_marked(&dir).unwrap());
        assert_eq!(names(&dir), vec![ASIDE]);

        fs::create_dir_all(dir.join("EBWebView/Default")).unwrap();
        assert!(!clear_if_marked(&dir).unwrap());
        assert!(dir.join("EBWebView/Default").exists());
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn a_new_install_clears_nothing() {
        let dir = scratch("new");
        fs::create_dir_all(dir.join("EBWebView/Default")).unwrap();
        assert!(!clear_if_marked(&dir).unwrap());
        assert_eq!(names(&dir), vec!["EBWebView"]);
        fs::remove_dir_all(&dir).unwrap();
        assert!(!clear_if_marked(&dir).unwrap(), "no folder yet");
        assert!(!dir.exists());
    }

    #[test]
    fn the_logs_are_kept() {
        let dir = marked("logs");
        let logs = dir.join(crate::util::log_file::LOG_FOLDER);
        fs::create_dir_all(&logs).unwrap();
        fs::write(logs.join("VibeCheck.log"), "this session").unwrap();
        fs::write(logs.join("VibeCheck.old.log"), "the session before").unwrap();
        fs::create_dir_all(dir.join("EBWebView/Default")).unwrap();

        assert!(clear_if_marked(&dir).unwrap());
        assert!(!dir.join("EBWebView").exists());
        assert_eq!(
            fs::read_to_string(logs.join("VibeCheck.log")).unwrap(),
            "this session"
        );
        assert_eq!(
            fs::read_to_string(logs.join("VibeCheck.old.log")).unwrap(),
            "the session before"
        );
        fs::remove_dir_all(&dir).unwrap();
    }

    /// All or nothing: a folder that can't be moved leaves everything there
    #[cfg(unix)]
    #[test]
    fn data_that_cant_be_moved_is_left_whole() {
        use std::os::unix::fs::PermissionsExt;
        let lock = |path: &Path, mode| {
            fs::set_permissions(path, fs::Permissions::from_mode(mode)).unwrap()
        };
        let dir = marked("in-use");
        for part in ["a", "b", "stuck", "z"] {
            fs::create_dir_all(dir.join(part)).unwrap();
            fs::write(dir.join(part).join("file"), part).unwrap();
        }
        // Moving a folder to another parent needs write access to it
        lock(&dir.join("stuck"), 0o500);
        for _ in 0..2 {
            assert!(clear_if_marked(&dir).is_err());
            for part in ["a", "b", "stuck", "z"] {
                assert_eq!(
                    fs::read_to_string(dir.join(part).join("file")).unwrap(),
                    part
                );
            }
            assert!(dir.join(VERSION_FILE).exists(), "tries again");
        }
        // Once it can be, it's cleared
        lock(&dir.join("stuck"), 0o700);
        assert!(clear_if_marked(&dir).unwrap());
        assert_eq!(names(&dir), vec![ASIDE]);
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn data_webview2_uses_is_left_whole() {
        let dir = marked("lock");
        fs::create_dir_all(dir.join("EBWebView/Default")).unwrap();
        // A lock that can't be removed (here a folder; in use, on Windows)
        fs::create_dir_all(dir.join(WEBVIEW2_LOCK)).unwrap();
        assert!(clear_if_marked(&dir).is_err());
        assert!(dir.join("EBWebView/Default").exists());

        // A stale one
        fs::remove_dir(dir.join(WEBVIEW2_LOCK)).unwrap();
        fs::write(dir.join(WEBVIEW2_LOCK), "").unwrap();
        assert!(clear_if_marked(&dir).unwrap());
        assert!(!dir.join("EBWebView").exists());
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn data_moved_aside_is_deleted_and_never_in_the_way() {
        let dir = marked("aside");
        // Left over from an earlier time
        fs::create_dir_all(dir.join(ASIDE).join("0/EBWebView")).unwrap();
        fs::create_dir_all(dir.join("EBWebView/Default")).unwrap();
        assert!(clear_if_marked(&dir).unwrap());
        assert_eq!(names(&dir.join(ASIDE)), vec!["0", "1"]);
        delete_aside(&dir);
        let deadline = Instant::now() + Duration::from_secs(5);
        while dir.join(ASIDE).exists() && Instant::now() < deadline {
            thread::sleep(Duration::from_millis(10));
        }
        assert!(names(&dir).is_empty());
        fs::remove_dir_all(&dir).unwrap();
    }
}
