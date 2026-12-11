/*
 * Hedon as a library. The Hedon app (main.rs) is `run` with its own
 * Tauri context and no extensions; another app can run it with its own
 * context and add commands, services and its own tray icon (see
 * extensions.rs).
 */

use std::sync::Arc;

use log::{error as logerr, info, trace, warn};
use parking_lot::Mutex;
use tauri::Manager;

pub use crate::extensions::Extensions;

/// What an app built on Hedon needs for its own session graphs and
/// outputs (see extensions.rs).
pub mod embed {
    /// The app's state and main actions, for code outside the window.
    pub use crate::control::{Control, ControlState, ToyService, ToyState};
    pub use crate::extensions::{SessionContext, SessionExtension};
    pub use crate::toy_handling::input_processor::penetration_systems::{
        PenetrationSystem, PenetrationSystemType,
    };
    /// A running graph and which one it is (see `SessionContext::graphs`).
    pub use crate::toy_handling::runtime::graph_runner::{GraphKey, GraphView};
    pub use crate::toy_handling::runtime::toy_graph::{add_feature_inputs, OSC_MODULE};
    /// Where a toy's sent levels are on the signal plane: its module and
    /// each motor's port (see toy_emitter_thread.rs `SentLevels`).
    pub use crate::toy_handling::runtime::toy_output::{feature_port_name, toy_module};
    pub use crate::toy_handling::toyops::{
        LevelTweaks, ProcessingMode, ToyParameter, VCFeatureType, VCToyFeature,
    };
    /// What `Extensions::toy_settings_location` is asked.
    pub use crate::vcore::config::toy_location::ToySettingsQuery;
}
use crate::{
    frontend::frontend_native,
    vcore::config::{
        self,
        app::{config_load, HedonConfig, WindowFrame},
    },
};

mod control;
mod error_signal_handler;
mod extensions;
mod frontend;
mod osc;
mod osc_api;
mod toy_handling;
mod tray;
mod util;
mod vcore;

/// Runs Hedon until the app exits. `context` is the app's
/// `tauri::generate_context!()`: its tauri.conf.json, icons and frontend.
pub fn run(context: tauri::Context<tauri::Wry>, extensions: Extensions) {
    // On Wayland the taskbar finds the app's icon through its app ID, which
    // GTK takes from the binary's name, matched against the .desktop file the
    // packages install. That file is named after productName
    // ("Hedon.desktop"), but dev builds' binary is named after the crate
    // and showed a generic icon. Use the product name everywhere.
    #[cfg(target_os = "linux")]
    {
        let config = context.config();
        let name = config
            .product_name
            .as_deref()
            .or(config.main_binary_name.as_deref())
            .unwrap_or("Hedon");
        glib::set_prgname(Some(name));
    }

    // Before anything opens them: the folders of the app's old name
    // (com.vibecheck) move to the new one
    let moved = util::renamed_folders::move_old_folders(&context.config().identifier);

    // First, so everything after is in the log file (and stderr in debug
    // builds); see util/log_file.rs for what's kept out of it
    util::log_file::init(&context.config().identifier);
    for line in moved {
        info!("{line}");
    }

    let hedon_state_pointer = Arc::new(Mutex::new(vcore::state::HedonState::new(
        HedonConfig::default(),
    )));
    trace!("HedonState created");
    // From here on, panics are shown in the app instead of silently ending a task
    error_signal_handler::panic_hook::install(hedon_state_pointer.lock().reporter.clone());

    // Only apps that configure the updater get it (it needs a key and an
    // endpoint)
    let has_updater = context.config().plugins.0.contains_key("updater");
    let tray_icon = extensions.tray_icon;
    let toy_settings = extensions.toy_settings;
    // Both read without Hedon's state lock (toy_location.rs)
    let avatar_catalog = hedon_state_pointer.lock().avatar_catalog.clone();

    let mut builder = tauri::Builder::default()
        //.plugin(tauri_plugin_os::init())
        // Restarts the app after an update is installed (relaunch() in
        // UpdateButton). Linux updates install in place and need it; the
        // Windows installer closes the app itself.
        .plugin(tauri_plugin_process::init())
        //.plugin(tauri_plugin_fs::init())
        //.plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        //.plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            warn!(
                "Another {} process mutex created.. Showing already running app.",
                app.package_info().name
            );
            let window = app
                .get_webview_window("main")
                .expect("Failed to get window main");
            window.show().expect("Failed to show window");
        }))
        // After the line above, so only the running app does it, and before
        // any window opens: clears the webview's data one last time
        .plugin(util::webview_data::plugin())
        .setup(move |app| {
            tray::build(app, tray_icon)?;
            Ok(())
        })
        .manage(vcore::state::VCStateMutex(hedon_state_pointer.clone()))
        .manage(vcore::config::toy_location::ToySettingsLocations(
            toy_settings,
        ))
        .manage(avatar_catalog);
    if has_updater {
        builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
    }
    for hook in extensions.builder {
        builder = hook(builder);
    }

    let hedon_commands: Box<dyn Fn(tauri::ipc::Invoke) -> bool + Send + Sync> =
        Box::new(tauri::generate_handler![
            frontend_native::hedon_version,
            frontend_native::hedon_updater_enabled,
            frontend_native::hedon_enable,
            frontend_native::hedon_disable,
            frontend_native::get_hedon_config,
            frontend_native::set_hedon_config,
            frontend_native::reset_hedon_config,
            frontend_native::get_toy_connection,
            frontend_native::set_toy_connection,
            frontend_native::set_saved_intiface_addresses,
            frontend_native::hedon_start_bt_scan,
            frontend_native::hedon_stop_bt_scan,
            frontend_native::alter_toy,
            frontend_native::open_default_browser,
            frontend_native::clear_osc_config,
            frontend_native::simulate_device_feature,
            frontend_native::sync_offline_toys,
            frontend_native::remove_offline_toy,
            frontend_native::get_oscquery_status,
            frontend_native::set_default_port_let_go,
            frontend_native::panic_stop,
            frontend_native::panic_resume,
            frontend_native::get_panic_state,
            frontend_native::set_diagnostics_enabled,
            frontend_native::open_log_folder,
            frontend_native::get_avatar_catalog,
            frontend_native::refresh_avatar_catalog,
            frontend_native::check_feature,
            //frontend_native::simulate_feature_osc_input,
        ]);
    let app_commands = extensions.commands;
    let app = builder
        .invoke_handler(move |invoke| {
            match extensions::handler_for(&app_commands, invoke.message.command()) {
                Some(handler) => handler(invoke),
                None => hedon_commands(invoke),
            }
        })
        .build(context)
        .expect("Failed to generate Tauri context");

    trace!("Tauri app built");

    let identifier = app.config().identifier.clone();
    info!("Got bundle id: {}", identifier);

    let vc_state_pointer = hedon_state_pointer.clone();
    {
        let mut vc_state = hedon_state_pointer.lock();

        let reporter = vc_state.reporter.clone();
        vc_state.config = match config_load(app.app_handle(), &reporter) {
            Ok(config) => config,
            Err(e) => {
                // Run on the defaults rather than not at all
                reporter.error(
                    "config",
                    "config_folder",
                    format!("{e} Hedon is using its default settings, and changes won't be saved."),
                );
                HedonConfig::default()
            }
        };
        // Older configs get a connection mode, and OSCQuery mode a port. The
        // saved port is kept unless another app has it (VRChat remembers it)
        let settled = vc_state.config.networking.settle();
        let moved = vc_state.config.networking.claim_saved_port();
        if settled || moved {
            if let Err(e) =
                vcore::ipc::call_plane::save_config(vc_state.config.clone(), app.app_handle())
            {
                logerr!("Couldn't save the connection settings: {:?}", e);
            }
        }
        // The state was created with a default config; apply the saved intensity
        let master_intensity = vc_state.config.master_intensity;
        vc_state.safety.set_intensity(master_intensity);

        vc_state.set_state_pointer(vc_state_pointer);
        trace!("State pointer set");
        vc_state.set_app_handle(app.app_handle());
        trace!("App handle set");
        vc_state
            .notice_handler_start()
            .expect("the app handle is set just above");
        trace!("Global message handler started");
        vc_state
            .init_toy_manager()
            .expect("the app handle is set just above");
        trace!("ToyManager initialized");
        vc_state.identifier = identifier;
        trace!("App Identifier set");

        vc_state
            .start_tmh(extensions.sessions)
            .expect("the app handle and toy manager are set just above");
        trace!("Started TMH");
        // Without the toy service Hedon still runs (OSC, settings); the
        // toy commands check for it and say it isn't running
        match vc_state.init_ceh() {
            Ok(()) => trace!("Started CEH"),
            Err(e) => {
                let reporter = vc_state.reporter.clone();
                reporter.error(
                    "bluetooth",
                    "toy_service",
                    format!("{e} Toys can't connect until Hedon restarts."),
                )
            }
        }
        vc_state
            .start_disabled_listener()
            .expect("nothing has started the off-state listener yet");
        trace!("Started DOL");
        // OSCQuery mode: advertise Hedon for as long as the app runs
        vc_state.apply_oscquery();
        // Setup help: the current avatar's parameters, also while off
        vc_state.start_avatar_catalog();
    }

    // The main window (tauri.conf.json, "create": false), made here with
    // the frame from the config: on Wayland a window's frame can't be
    // swapped once it's made (tao gives a frameless one an empty title bar).
    // Start minimized makes it hidden: the tray icon, or opening Hedon
    // again (single instance, above), shows it.
    let (frame, start_minimized) = {
        let config = &hedon_state_pointer.lock().config;
        (config.window_frame, config.start_minimized)
    };
    open_main_window(app.app_handle(), frame, !start_minimized);

    register_panic_hotkey(app.app_handle());

    for start in extensions.on_start {
        start(app.app_handle());
    }

    app.run(|_app_handle, event| {
        match event {
            tauri::RunEvent::WindowEvent {
                label,
                event: tauri::WindowEvent::CloseRequested { api, .. },
                ..
            } => {
                let minimize_on_exit = {
                    _app_handle
                        .state::<vcore::state::VCStateMutex>()
                        .0
                        .lock()
                        .config
                        .minimize_on_exit
                };

                if minimize_on_exit {
                    let window = _app_handle
                        .get_webview_window(&label)
                        .expect("Failed to get window to minimize");
                    trace!("Closing window: {}", window.label());
                    window.hide().expect("Failed to hide window for minimize");
                    api.prevent_close();
                } else {
                    // Let exit
                }
            }
            tauri::RunEvent::ExitRequested { .. } => {
                // On exit
            }
            tauri::RunEvent::MainEventsCleared => {}
            tauri::RunEvent::Ready => {
                info!("App Ready");
            }
            _ => {}
        }
    });
}

/// Makes the main window from the app's window config, with `frame`, shown
/// or (`visible` false) hidden in the tray. The page reads
/// `window.__HEDON_FRAME__` to know which frame it's in
/// (src/lib/windowFrame.ts).
fn open_main_window(app: &tauri::AppHandle, frame: WindowFrame, visible: bool) {
    let Some(config) = app
        .config()
        .app
        .windows
        .iter()
        .find(|w| w.label == "main")
        .cloned()
    else {
        logerr!("No main window in the app's config");
        return;
    };
    let system = frame == WindowFrame::System;
    let built = tauri::WebviewWindowBuilder::from_config(app, &config).and_then(|b| {
        b.decorations(system)
            .visible(visible)
            .initialization_script(format!(
                "window.__HEDON_FRAME__ = {};",
                if system { "\"system\"" } else { "\"hedon\"" }
            ))
            .build()
    });
    if let Err(e) = built {
        logerr!("Couldn't open the main window: {e}");
    }
}

/// Registers the panic hotkey. The global shortcut plugin is added after the
/// app is built so that a failure (e.g. no global shortcuts under Wayland, or
/// the combo already taken) only loses the hotkey instead of stopping the
/// app from starting. The panic button and OSC parameter still work.
#[cfg(not(any(target_os = "android", target_os = "ios")))]
fn register_panic_hotkey(app_handle: &tauri::AppHandle) {
    use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
    use vcore::panic::{trigger_panic, PANIC_HOTKEY};

    let plugin = tauri_plugin_global_shortcut::Builder::new()
        .with_handler(|app, _shortcut, event| {
            if event.state == ShortcutState::Pressed {
                trigger_panic(app);
            }
        })
        .build();
    if let Err(e) = app_handle.plugin(plugin) {
        warn!("Global shortcuts unavailable, no panic hotkey: {}", e);
        return;
    }
    match app_handle.global_shortcut().register(PANIC_HOTKEY) {
        Ok(()) => info!("Panic hotkey: {}", PANIC_HOTKEY),
        Err(e) => warn!("Panic hotkey {} unavailable: {}", PANIC_HOTKEY, e),
    }
}

#[cfg(any(target_os = "android", target_os = "ios"))]
fn register_panic_hotkey(_app_handle: &tauri::AppHandle) {}
