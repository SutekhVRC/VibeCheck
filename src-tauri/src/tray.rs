/*
 * The system tray icon and its menu.
 *
 *   VibeCheck 0.6.2               (header, greyed out)
 *   On · 2 toys connected         (status, greyed out)
 *   ---
 *   Stop all toys / Resume toys   (panic stop, same as Ctrl+Alt+P)
 *   Turn VibeCheck on / off
 *   Look for toys
 *   ---
 *   Show window / Hide window
 *   ---
 *   Restart
 *   Quit VibeCheck
 *
 * The menu is drawn by the operating system, so it can't be themed. Turning
 * on or off and scanning go through the frontend, as the OSC commands do
 * (FeStateEvent), so the app's own state stays in step.
 *
 * The icon gets a green dot while a toy is connected and VRChat's OSC data
 * arrives (osc/data_watch.rs), and loses it while all toys are stopped. The
 * dot doesn't move: every change replaces the whole icon.
 *
 * The changing lines and the dot are refreshed after every tray action, and checked once
 * a second for changes made anywhere else (sidebar, OSC, toys connecting).
 * The check never waits for the state lock: if it's busy, it tries again on
 * the next pass.
 */

use std::time::Duration;

use log::warn;
use parking_lot::Mutex;
use tauri::{
    image::Image,
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, Wry,
};

use crate::{
    frontend::frontend_types::{FeCoreEvent, FeOscData, FeStateEvent},
    vcore::{
        ipc::emit_plane::emit_core_event,
        panic,
        state::{RunningState, VCStateMutex},
    },
};

const REFRESH_EVERY: Duration = Duration::from_secs(1);

/// What the changing lines show
#[derive(Clone, Copy, PartialEq, Eq)]
struct Status {
    running: bool,
    panicked: bool,
    toys: usize,
    receiving: bool,
    window_visible: bool,
}

impl Status {
    /// Whether the icon has the green dot
    fn dot(self) -> bool {
        self.running && !self.panicked && self.toys > 0 && self.receiving
    }
}

/// The tray icon, without and with the green dot
struct TrayDot {
    tray: TrayIcon<Wry>,
    plain: Image<'static>,
    dotted: Image<'static>,
    shown: Mutex<bool>,
}

/// The menu items whose text changes
struct TrayMenu {
    status: MenuItem<Wry>,
    panic: MenuItem<Wry>,
    power: MenuItem<Wry>,
    window: MenuItem<Wry>,
    shown: Mutex<Option<Status>>,
}

/// Builds the tray; `icon` replaces VibeCheck's (an app's own, see
/// extensions.rs).
pub fn build(app: &tauri::App, icon: Option<Image<'static>>) -> tauri::Result<()> {
    let version = app.package_info().version.to_string();
    // The app's product name from its tauri.conf.json
    let name = app.package_info().name.clone();
    let header = MenuItem::with_id(
        app,
        "header",
        format!("{name} {version}"),
        false,
        None::<&str>,
    )?;
    let status = MenuItem::with_id(app, "status", "Off", false, None::<&str>)?;
    let panic_item = MenuItem::with_id(app, "panic", "Stop all toys", true, None::<&str>)?;
    let power = MenuItem::with_id(app, "power", "Turn VibeCheck on", true, None::<&str>)?;
    let scan = MenuItem::with_id(app, "scan", "Look for toys", true, None::<&str>)?;
    let window = MenuItem::with_id(app, "window", "Hide window", true, None::<&str>)?;
    let restart = MenuItem::with_id(app, "restart", "Restart", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", format!("Quit {name}"), true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &header,
            &status,
            &PredefinedMenuItem::separator(app)?,
            &panic_item,
            &power,
            &scan,
            &PredefinedMenuItem::separator(app)?,
            &window,
            &PredefinedMenuItem::separator(app)?,
            &restart,
            &quit,
        ],
    )?;

    app.manage(TrayMenu {
        status,
        panic: panic_item,
        power,
        window,
        shown: Mutex::new(None),
    });

    // A simpler version of the app icon that stays readable at tray size
    // (icons/source/app-icon-small.svg), unless the app brings its own
    let plain = icon.unwrap_or_else(|| tauri::include_image!("icons/tray.png"));
    let dotted = with_dot(&plain);

    let tray = TrayIconBuilder::new()
        .menu(&menu)
        .tooltip(&name)
        .icon(plain.clone())
        // Windows: left click opens the window, right click the menu. Linux
        // trays always open the menu.
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_window(tray.app_handle());
                refresh(tray.app_handle());
            }
        })
        .on_menu_event(|app, event| {
            match event.id.as_ref() {
                "panic" => {
                    if panic::is_panicked(app) {
                        panic::resume_from_panic(app);
                    } else {
                        panic::trigger_panic(app);
                    }
                }
                "power" => {
                    let event = if is_running(app) {
                        FeStateEvent::Disable
                    } else {
                        FeStateEvent::Enable
                    };
                    emit_core_event(app, FeCoreEvent::State(event));
                }
                "scan" => {
                    let event = if is_running(app) {
                        FeStateEvent::Scan
                    } else {
                        FeStateEvent::EnableAndScan
                    };
                    emit_core_event(app, FeCoreEvent::State(event));
                }
                "window" => match app.get_webview_window("main") {
                    Some(window) if window.is_visible().unwrap_or(false) => {
                        let _ = window.hide();
                    }
                    _ => show_window(app),
                },
                "restart" => app.restart(),
                "quit" => app.exit(0),
                _ => {}
            }
            refresh(app);
        })
        .build(app)?;

    app.manage(TrayDot {
        tray,
        plain,
        dotted,
        shown: Mutex::new(false),
    });

    let app_handle = app.handle().clone();
    std::thread::spawn(move || loop {
        std::thread::sleep(REFRESH_EVERY);
        refresh(&app_handle);
    });

    refresh(app.handle());
    Ok(())
}

const DOT_COLOR: [u8; 3] = [34, 197, 94];

/// `icon` with a green dot in its bottom right corner, set apart from the
/// icon by a clear ring.
fn with_dot(icon: &Image<'_>) -> Image<'static> {
    let (width, height) = (icon.width(), icon.height());
    let mut rgba = icon.rgba().to_vec();
    let size = width.min(height) as f32;
    let radius = size * 0.2;
    let ring = radius + size * 0.06;
    let (cx, cy) = (width as f32 - radius, height as f32 - radius);
    for (i, pixel) in rgba.as_chunks_mut::<4>().0.iter_mut().enumerate() {
        let x = (i as u32 % width) as f32 + 0.5;
        let y = (i as u32 / width) as f32 + 0.5;
        let distance = (x - cx).hypot(y - cy);
        // How much of the pixel the circle covers
        let covered = |r: f32| (r - distance + 0.5).clamp(0.0, 1.0);
        pixel[3] = (pixel[3] as f32 * (1.0 - covered(ring))).round() as u8;
        let dot = covered(radius);
        if dot > 0.0 {
            pixel[..3].copy_from_slice(&DOT_COLOR);
            pixel[3] = (dot * 255.0).round() as u8;
        }
    }
    Image::new_owned(rgba, width, height)
}

fn show_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn is_running(app: &AppHandle) -> bool {
    matches!(
        app.state::<VCStateMutex>().0.lock().running,
        RunningState::Running
    )
}

/// Updates the changing lines if anything changed. Skips this pass if the
/// state is busy.
fn refresh(app: &AppHandle) {
    let Some(tray) = app.try_state::<TrayMenu>() else {
        return;
    };
    let (running, panicked, toys, receiving) = {
        let state = app.state::<VCStateMutex>();
        let Some(vc_lock) = state.0.try_lock() else {
            return;
        };
        (
            matches!(vc_lock.running, RunningState::Running),
            vc_lock.safety.is_panicked(),
            vc_lock
                .core_toy_manager
                .as_ref()
                .map_or(0, |m| m.online_toys.len()),
            vc_lock.osc_data.data() == FeOscData::Receiving,
        )
    };
    // Asked after letting go of the state: off the main thread, this waits
    // for the main thread, which may itself be waiting for the state (when
    // the window is closed), and holding it here would freeze both
    let window_visible = app
        .get_webview_window("main")
        .and_then(|w| w.is_visible().ok())
        .unwrap_or(false);
    let status = Status {
        running,
        panicked,
        toys,
        receiving,
        window_visible,
    };

    let mut shown = tray.shown.lock();
    if *shown == Some(status) {
        return;
    }
    *shown = Some(status);
    drop(shown);

    set_dot(app, status.dot());

    let set = |item: &MenuItem<Wry>, text: &str| {
        if let Err(e) = item.set_text(text) {
            warn!("Couldn't update the tray menu: {}", e);
        }
    };
    set(&tray.status, &status_line(status));
    set(
        &tray.panic,
        if status.panicked {
            "Resume toys"
        } else {
            "Stop all toys"
        },
    );
    set(
        &tray.power,
        if status.running {
            "Turn VibeCheck off"
        } else {
            "Turn VibeCheck on"
        },
    );
    set(
        &tray.window,
        if status.window_visible {
            "Hide window"
        } else {
            "Show window"
        },
    );
}

/// Puts the green dot on the icon or takes it off, if that changes anything.
fn set_dot(app: &AppHandle, dot: bool) {
    let Some(icon) = app.try_state::<TrayDot>() else {
        return;
    };
    if std::mem::replace(&mut *icon.shown.lock(), dot) == dot {
        return;
    }
    let image = if dot { &icon.dotted } else { &icon.plain };
    if let Err(e) = icon.tray.set_icon(Some(image.clone())) {
        warn!("Couldn't update the tray icon: {}", e);
    }
}

fn status_line(status: Status) -> String {
    if status.panicked {
        return "All toys stopped".to_owned();
    }
    if !status.running {
        return "Off".to_owned();
    }
    match status.toys {
        0 => "On \u{b7} No toys connected".to_owned(),
        1 => "On \u{b7} 1 toy connected".to_owned(),
        n => format!("On \u{b7} {n} toys connected"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn status_line_reads_naturally() {
        let status = |running, panicked, toys| Status {
            running,
            panicked,
            toys,
            receiving: false,
            window_visible: true,
        };
        assert_eq!(status_line(status(false, false, 0)), "Off");
        assert_eq!(
            status_line(status(true, false, 0)),
            "On \u{b7} No toys connected"
        );
        assert_eq!(
            status_line(status(true, false, 1)),
            "On \u{b7} 1 toy connected"
        );
        assert_eq!(
            status_line(status(true, false, 3)),
            "On \u{b7} 3 toys connected"
        );
        assert_eq!(status_line(status(true, true, 3)), "All toys stopped");
    }

    #[test]
    fn the_dot_needs_a_toy_and_osc_data() {
        let on = Status {
            running: true,
            panicked: false,
            toys: 1,
            receiving: true,
            window_visible: false,
        };
        assert!(on.dot());
        assert!(!Status { toys: 0, ..on }.dot());
        assert!(!Status {
            receiving: false,
            ..on
        }
        .dot());
        assert!(!Status {
            running: false,
            ..on
        }
        .dot());
        assert!(!Status {
            panicked: true,
            ..on
        }
        .dot());
    }

    #[test]
    fn the_dot_only_changes_its_corner() {
        let plain = Image::new_owned([10, 20, 30, 255].repeat(64 * 64), 64, 64);
        let dotted = with_dot(&plain);
        assert_eq!((dotted.width(), dotted.height()), (64, 64));
        let pixel = |x: usize, y: usize| &dotted.rgba()[(y * 64 + x) * 4..][..4];
        assert_eq!(pixel(0, 0), [10, 20, 30, 255]);
        assert_eq!(pixel(51, 51)[..3], DOT_COLOR);
        assert_eq!(pixel(51, 51)[3], 255);
        // The clear ring
        assert_eq!(pixel(36, 51)[3], 0);
    }
}
