use crate::util::toy_service::{SavedAddress, ToyConnection, ToyServiceStatus};
use log::{debug, error as logerr, info, trace, warn};
use serde::Serialize;
use std::{fs, net::SocketAddrV4, str::FromStr, thread, time::Duration};
use tauri::Manager;
use ts_rs::TS;

use crate::{
    frontend::frontend_types::{
        FeHedonConfig, FeOscMode, FeOscQueryStatus, FeToyEvent, FeVCFeatureType,
    },
    osc::{OSCNetworking, OscMode},
    toy_handling::{
        toy_command_processor::command_toy,
        toyops::{VCFeatureType, VCToy},
    },
    util::fs::{build_path_file, get_config_dir},
    vcore::{
        config::app::{HedonConfig, MAX_SCAN_LENGTH, MIN_PANEL_OPACITY},
        errors::{
            backend::{HedonConfigError, HedonFSError, ToyAlterError},
            frontend::VCFeError,
            VcoreError,
        },
        ipc::emit_plane::emit_toy_event,
        scan,
        state::{HedonState, RunningState, VCStateMutex},
    },
};

#[derive(Clone, Debug)]
pub enum ToyUpdate {
    AlterToy(VCToy),
    RemoveToy(u32),
    AddToy(VCToy),
}

#[derive(Debug)]
pub enum TmSig {
    StopListening,
    StartListening(OSCNetworking),
    TMHReset,
    /*
    Running,
    Stopped,
    */
    Listening,
    BindError,
}

#[derive(Debug)]
pub enum ToyManagementEvent {
    Tu(ToyUpdate),
    Sig(TmSig),
}

pub async fn native_hedon_disable(
    vc_state: tauri::State<'_, VCStateMutex>,
) -> Result<(), VCFeError> {
    let mut vc_lock = vc_state.0.lock();
    trace!("Got vc_lock");
    if let RunningState::Stopped = vc_lock.running {
        return Err(VCFeError::DisableFailure);
    }

    if vc_lock.bp_client.is_none() {
        return Err(VCFeError::ToyServiceNotRunning);
    }

    trace!("Calling destroy_toy_update_handler()");
    vc_lock.destroy_toy_update_handler().await;
    trace!("TUH destroyed");

    // Checked above
    let bpc = vc_lock.bp_client.as_ref().expect("checked above");
    let _ = bpc.stop_scanning().await;
    scan::scan_stopped();
    if let Err(e) = bpc.stop_all_devices().await {
        warn!("Couldn't stop every toy while turning off: {}", e);
    }

    info!("ButtplugClient stopped operations");

    // Only fails if the toy runtime task has stopped, in which case nothing
    // is running to reset
    if vc_lock
        .tme_send_tx
        .send(ToyManagementEvent::Sig(TmSig::TMHReset))
        .is_err()
    {
        logerr!("Couldn't send TMHReset: the toy runtime task has stopped");
    } else {
        info!("Sent TMHReset signal");
    }

    vc_lock.running = RunningState::Stopped;

    info!("Starting disabled state OSC cmd listener");
    match vc_lock.start_disabled_listener() {
        Ok(()) => (),
        Err(_e) => {
            return Err(VCFeError::Vcore(
                VcoreError::DisabledOscListenerThreadRunning,
            ))
        }
    }

    Ok(())
}

pub async fn native_hedon_enable(
    vc_state: tauri::State<'_, VCStateMutex>,
) -> Result<(), VCFeError> {
    let mut vc_lock = vc_state.0.lock();

    if let RunningState::Running = vc_lock.running {
        return Ok(());
    }

    if vc_lock.bp_client.is_none() {
        return Err(VCFeError::ToyServiceNotRunning);
    }

    info!("Stopping DOL");
    vc_lock.stop_disabled_listener().await;

    let result = start_session(&mut vc_lock).await;
    if result.is_err() {
        // Still off: listen for the avatar turning Hedon on, and keep
        // the port held
        info!("Couldn't turn on: starting the DOL again");
        vc_lock.restart_disabled_listener();
    }
    result
}

/// Starts listening for OSC, which turns Hedon on.
async fn start_session(vc_lock: &mut HedonState) -> Result<(), VCFeError> {
    if vc_lock
        .tme_send_tx
        .send(ToyManagementEvent::Sig(TmSig::StartListening(
            vc_lock.config.networking.clone(),
        )))
        .is_err()
    {
        logerr!("Couldn't send StartListening: the toy runtime task has stopped");
        return Err(VCFeError::EnableFailure);
    }

    match vc_lock.tme_recv_rx.recv().await {
        Some(tme) => match tme {
            ToyManagementEvent::Sig(sig) => match sig {
                TmSig::Listening => {
                    vc_lock.running = RunningState::Running;
                    vc_lock.init_toy_update_handler().await;
                    Ok(())
                }
                TmSig::BindError => {
                    logerr!("Bind Error in TME sig: Sending shutdown signal!");

                    let _ = vc_lock
                        .tme_send_tx
                        .send(ToyManagementEvent::Sig(TmSig::StopListening));
                    vc_lock.running = RunningState::Stopped;
                    Err(VCFeError::EnableBindFailure)
                }
                _ => {
                    warn!("Got incorrect TME signal.");
                    Err(VCFeError::EnableFailure)
                }
            },
            _ => {
                warn!("Got ToyUpdate in vc_enable().");
                Err(VCFeError::EnableFailure)
            }
        },
        None => {
            warn!("Failed to recv from TME receiver.");
            Err(VCFeError::EnableFailure)
        }
    }
}

/// What OSCQuery mode is doing, for Settings > Connection.
pub fn native_get_oscquery_status(vc_state: tauri::State<'_, VCStateMutex>) -> FeOscQueryStatus {
    let (oscquery, data) = {
        let vc_lock = vc_state.0.lock();
        (vc_lock.oscquery.clone(), vc_lock.osc_data.data())
    };
    let status = oscquery.status();
    FeOscQueryStatus {
        advertising: status.advertising,
        vrchat: status.vrchat.map(|addr| addr.to_string()),
        error: status.error,
        holding_default_port: status.holding_default_port,
        default_port_let_go: oscquery.default_port_let_go(),
        data,
    }
}

/// Lets go of VRChat's default port, or holds it again, and returns how it
/// stands then. The state isn't locked meanwhile.
pub async fn native_set_default_port_let_go(
    vc_state: tauri::State<'_, VCStateMutex>,
    let_go: bool,
) -> FeOscQueryStatus {
    let oscquery = vc_state.0.lock().oscquery.clone();
    oscquery.set_default_port_let_go(let_go).await;
    native_get_oscquery_status(vc_state)
}

pub async fn native_hedon_start_bt_scan(
    vc_state: tauri::State<'_, VCStateMutex>,
) -> Result<(), VCFeError> {
    let vc_lock = vc_state.0.lock();

    if vc_lock.bp_client.is_none() {
        return Err(VCFeError::ToyServiceNotRunning);
    }

    if let Err(e) = vc_lock
        .tme_send_tx
        .send(ToyManagementEvent::Sig(TmSig::StartListening(
            vc_lock.config.networking.clone(),
        )))
    {
        logerr!("Failed to send StartListening sig to tmh.");
        return Err(VCFeError::StartScanFailure(e.to_string()));
    }

    info!("StartListening sent to TMH. Trying to start scanning..");

    if let Err(e) = vc_lock
        .bp_client
        .as_ref()
        .expect("checked above")
        .start_scanning()
        .await
    {
        logerr!("Failed to scan for bluetooth devices: {}", e);
        return Err(VCFeError::StartScanFailure(e.to_string()));
    }
    info!("Started Scanning..");
    scan::stop_after_scan_length(&vc_lock, vc_state.0.clone());
    Ok(())
}

pub async fn native_hedon_stop_bt_scan(
    vc_state: tauri::State<'_, VCStateMutex>,
) -> Result<(), VCFeError> {
    let vc_lock = vc_state.0.lock();

    if vc_lock.bp_client.is_none() {
        return Err(VCFeError::ToyServiceNotRunning);
    }

    if let Err(e) = vc_lock
        .bp_client
        .as_ref()
        .expect("checked above")
        .stop_scanning()
        .await
    {
        logerr!("Failed to stop scan for bluetooth devices: {}", e);
        return Err(VCFeError::StopScanFailure(e.to_string()));
    }
    scan::scan_stopped();
    info!("Stopped Scanning..");
    Ok(())
}

/// main.rs sets the app handle before the window opens, so before any command.
const APP_HANDLE_SET: &str = "the app handle is set at startup, before any command";

pub fn native_get_hedon_config(vc_state: tauri::State<'_, VCStateMutex>) -> FeHedonConfig {
    let config = {
        let vc_lock = vc_state.0.lock();
        vc_lock.config.clone()
    };

    FeHedonConfig {
        networking: config.networking.to_fe(),
        scan_on_disconnect: config.scan_on_disconnect,
        minimize_on_exit: config.minimize_on_exit,
        start_minimized: config.start_minimized,
        desktop_notifications: config.desktop_notifications,
        show_toy_advanced: config.show_toy_advanced,
        show_feature_advanced: config.show_feature_advanced,
        master_intensity: config.master_intensity,
        scan_length: config.scan_length,
        theme: config.theme,
        auto_enable_on_scan: config.auto_enable_on_scan,
        sidebar_collapsed: config.sidebar_collapsed,
        panel_opacity: config.panel_opacity,
        background_art: config.background_art,
        window_frame: config.window_frame,
    }
}

/// `value` kept between `min` and `max`; NaN or infinite gives `max`
fn within(value: f64, min: f64, max: f64) -> f64 {
    if value.is_finite() {
        value.clamp(min, max)
    } else {
        max
    }
}

pub fn native_set_hedon_config(
    vc_state: tauri::State<'_, VCStateMutex>,
    fe_vc_config: FeHedonConfig,
) -> Result<(), VCFeError> {
    info!("Got fe_vc_config: {:?}", fe_vc_config);
    let bind = match SocketAddrV4::from_str(&fe_vc_config.networking.bind) {
        Ok(sa) => sa,
        Err(_e) => return Err(VCFeError::InvalidBindEndpoint),
    };

    let remote = match SocketAddrV4::from_str(&fe_vc_config.networking.remote) {
        Ok(sa) => sa,
        Err(_e) => return Err(VCFeError::InvalidRemoteEndpoint),
    };

    let mode = match fe_vc_config.networking.mode {
        FeOscMode::OscQuery => OscMode::OscQuery,
        FeOscMode::Manual => OscMode::Manual,
    };

    let config = {
        let mut vc_lock = vc_state.0.lock();
        let old_listen = vc_lock.config.networking.listen_addr();
        let old_mode = vc_lock.config.networking.mode();
        vc_lock.config.networking.bind = bind;
        vc_lock.config.networking.remote = remote;
        vc_lock.config.networking.mode = Some(mode);
        // Switching to OSCQuery picks its port the first time
        vc_lock.config.networking.settle();
        // Applies straight away: OSCQuery advertising starts or stops, and
        // the off-state listener moves to the new address (while on, the
        // frontend turns Hedon off first, so the next session uses it)
        let new_listen = vc_lock.config.networking.listen_addr();
        if vc_lock.config.networking.mode() != old_mode || new_listen != old_listen {
            vc_lock.apply_oscquery();
        }
        if new_listen != old_listen {
            vc_lock.restart_disabled_listener();
        }
        vc_lock.config.scan_on_disconnect = fe_vc_config.scan_on_disconnect;
        vc_lock.config.minimize_on_exit = fe_vc_config.minimize_on_exit;
        vc_lock.config.start_minimized = fe_vc_config.start_minimized;
        vc_lock.config.desktop_notifications = fe_vc_config.desktop_notifications;
        vc_lock.config.show_toy_advanced = fe_vc_config.show_toy_advanced;
        vc_lock.config.show_feature_advanced = fe_vc_config.show_feature_advanced;
        let master_intensity = if fe_vc_config.master_intensity.is_finite() {
            fe_vc_config.master_intensity.clamp(0.0, 1.0)
        } else {
            1.0
        };
        vc_lock.config.master_intensity = master_intensity;
        vc_lock.config.scan_length = fe_vc_config.scan_length.min(MAX_SCAN_LENGTH);
        vc_lock.config.theme = fe_vc_config.theme;
        vc_lock.config.auto_enable_on_scan = fe_vc_config.auto_enable_on_scan;
        vc_lock.config.sidebar_collapsed = fe_vc_config.sidebar_collapsed;
        vc_lock.config.panel_opacity = within(fe_vc_config.panel_opacity, MIN_PANEL_OPACITY, 1.0);
        vc_lock.config.background_art = within(fe_vc_config.background_art, 0.0, 1.0);
        vc_lock.config.window_frame = fe_vc_config.window_frame;
        // Applies straight away, including to toys that are already running
        vc_lock.safety.set_intensity(master_intensity);

        vc_lock.config.clone()
    };

    let app_handle = {
        let vc_lock = vc_state.0.lock();
        vc_lock.app_handle.clone().expect(APP_HANDLE_SET)
    };

    match save_config(config, &app_handle) {
        Ok(()) => Ok(()),
        Err(e) => match e {
            HedonConfigError::SerializeError => Err(VCFeError::SerializeFailure),
            HedonConfigError::WriteFailure => Err(VCFeError::WriteFailure),
            HedonConfigError::ConfigDirFail => Err(VCFeError::ConfigDirFailure),
        },
    }
}

/// The toy connection setting and how it's doing, for Settings.
#[derive(Serialize, Debug, Clone, TS)]
#[ts(export)]
pub struct FeToyConnectionState {
    pub connection: ToyConnection,
    pub status: ToyServiceStatus,
    /// Intiface addresses that connected before, newest first.
    pub saved: Vec<SavedAddress>,
}

pub fn native_get_toy_connection(vc_state: tauri::State<'_, VCStateMutex>) -> FeToyConnectionState {
    let vc_lock = vc_state.0.lock();
    let status = vc_lock.toy_service_status.lock().clone();
    FeToyConnectionState {
        connection: vc_lock.config.toy_connection.clone(),
        status,
        saved: vc_lock.config.intiface_addresses.clone(),
    }
}

/// Saves the user's edits to the remembered Intiface addresses (renames and
/// removals). Returns the list as saved (tidied).
pub fn native_set_saved_intiface_addresses(
    vc_state: tauri::State<'_, VCStateMutex>,
    addresses: Vec<SavedAddress>,
) -> Result<Vec<SavedAddress>, VCFeError> {
    let addresses =
        crate::util::toy_service::tidy_saved(addresses).map_err(VCFeError::InvalidToyConnection)?;
    let (config, app_handle) = {
        let mut vc_lock = vc_state.0.lock();
        vc_lock.config.intiface_addresses = addresses.clone();
        (
            vc_lock.config.clone(),
            vc_lock.app_handle.clone().expect(APP_HANDLE_SET),
        )
    };
    save_config(config, &app_handle).map_err(|e| match e {
        HedonConfigError::SerializeError => VCFeError::SerializeFailure,
        HedonConfigError::WriteFailure => VCFeError::WriteFailure,
        HedonConfigError::ConfigDirFail => VCFeError::ConfigDirFailure,
    })?;
    Ok(addresses)
}

/// Saves the toy connection and switches to it straight away (toys on the
/// old connection leave). Returns the setting as saved (tidied).
pub fn native_set_toy_connection(
    vc_state: tauri::State<'_, VCStateMutex>,
    connection: ToyConnection,
) -> Result<ToyConnection, VCFeError> {
    let connection = connection
        .normalized()
        .map_err(VCFeError::InvalidToyConnection)?;
    let (config, app_handle) = {
        let mut vc_lock = vc_state.0.lock();
        vc_lock.config.toy_connection = connection.clone();
        // Chosen by the user: remember its address once it connects
        vc_lock.remember_next_connection = true;
        vc_lock.set_toy_connection(connection.clone());
        (
            vc_lock.config.clone(),
            vc_lock.app_handle.clone().expect(APP_HANDLE_SET),
        )
    };
    save_config(config, &app_handle).map_err(|e| match e {
        HedonConfigError::SerializeError => VCFeError::SerializeFailure,
        HedonConfigError::WriteFailure => VCFeError::WriteFailure,
        HedonConfigError::ConfigDirFail => VCFeError::ConfigDirFailure,
    })?;
    Ok(connection)
}

/// Puts every app setting back to its default and saves. Toy settings are
/// separate and untouched.
///
/// The OSCQuery port is kept: VRChat ignores mDNS goodbyes and keeps sending
/// to a port it has found, so moving it would leave VRChat sending to a
/// closed port. The frontend turns Hedon off first, like a port change.
pub fn native_reset_hedon_config(
    vc_state: tauri::State<'_, VCStateMutex>,
) -> Result<(), VCFeError> {
    info!("Resetting Hedon settings to defaults");
    let (config, app_handle) = {
        let mut vc_lock = vc_state.0.lock();
        let old_listen = vc_lock.config.networking.listen_addr();
        let old_mode = vc_lock.config.networking.mode();

        let config = reset_config(&vc_lock.config);
        vc_lock.config = config;

        let new_listen = vc_lock.config.networking.listen_addr();
        if vc_lock.config.networking.mode() != old_mode || new_listen != old_listen {
            vc_lock.apply_oscquery();
        }
        if new_listen != old_listen {
            vc_lock.restart_disabled_listener();
        }
        let intensity = vc_lock.config.master_intensity;
        vc_lock.safety.set_intensity(intensity);
        // Back to this computer's Bluetooth, if it was on Intiface
        let connection = vc_lock.config.toy_connection.clone();
        vc_lock.set_toy_connection(connection);

        (
            vc_lock.config.clone(),
            vc_lock.app_handle.clone().expect(APP_HANDLE_SET),
        )
    };

    save_config(config, &app_handle).map_err(|e| match e {
        HedonConfigError::SerializeError => VCFeError::SerializeFailure,
        HedonConfigError::WriteFailure => VCFeError::WriteFailure,
        HedonConfigError::ConfigDirFail => VCFeError::ConfigDirFailure,
    })
}

/// The default config, keeping `current`'s OSCQuery port (and picking one if
/// there's none yet)
fn reset_config(current: &HedonConfig) -> HedonConfig {
    let mut config = HedonConfig::default();
    config.networking.oscquery_port = current.networking.oscquery_port;
    // A list to pick from, not a setting: kept, so nobody types them again
    config.intiface_addresses = current.intiface_addresses.clone();
    config.networking.settle();
    config
}

pub(crate) fn save_config(
    config: HedonConfig,
    app_handle: &tauri::AppHandle,
) -> Result<(), HedonConfigError> {
    let json_config_str = match serde_json::to_string(&config) {
        Ok(s) => s,
        Err(_e) => {
            logerr!("[!] Failed to serialize HedonConfig into a String.");
            return Err(HedonConfigError::SerializeError);
        }
    };

    let config_dir = match get_config_dir(app_handle) {
        Ok(d) => d,
        Err(_) => return Err(HedonConfigError::ConfigDirFail),
    };

    let vc_config_file = build_path_file(&[&config_dir, "Config.json"]);

    match fs::write(vc_config_file, json_config_str) {
        Ok(()) => {}
        Err(_e) => {
            logerr!("[!] Failure writing Hedon config.");
            return Err(HedonConfigError::WriteFailure);
        }
    }
    Ok(())
}

pub fn native_alter_toy(
    vc_state: tauri::State<'_, VCStateMutex>,
    app_handle: tauri::AppHandle,
    altered: VCToy,
) -> Result<(), ToyAlterError> {
    let alter_clone = altered.clone();
    // The change still reaches the running toy; it just won't survive a restart
    if let Err(e) = altered.save_toy_config() {
        vc_state.0.lock().reporter.warning(
            "toys",
            "save_toy_config",
            format!(
                "Couldn't save {}'s settings: {e} The change applies until Hedon restarts.",
                altered.toy_name
            ),
        );
    }
    debug!("Altered toy config: {:#?}", altered);

    let send_res = {
        let vc_lock = vc_state.0.lock();
        let res = vc_lock
            .tme_send_tx
            .send(ToyManagementEvent::Tu(ToyUpdate::AlterToy(altered)));
        emit_toy_event(&app_handle, FeToyEvent::Update(alter_clone.to_fe()));
        res
    };

    match send_res {
        Ok(()) => Ok(()),
        Err(_e) => Err(ToyAlterError::TMESendFailure),
    }
}

/// Loads every toy's settings again from wherever they're kept now (see
/// toy_location.rs), e.g. after the avatar changed: connected toys use them
/// straight away (a fresh graph, as when they're edited), and the window
/// shows them, saved toys too. Nothing is saved.
pub fn native_reload_toy_settings(app_handle: &tauri::AppHandle) {
    let state = app_handle.state::<VCStateMutex>();
    let mut vc_lock = state.0.lock();
    let reloaded: Vec<VCToy> = vc_lock
        .toy_manager_mut()
        .online_toys
        .values_mut()
        .filter_map(|toy| toy.reload_toy_config().then(|| toy.clone()))
        .collect();
    for toy in reloaded {
        info!("Reloaded {}'s settings", toy.toy_name);
        emit_toy_event(app_handle, FeToyEvent::Update(toy.to_fe()));
        if vc_lock
            .tme_send_tx
            .send(ToyManagementEvent::Tu(ToyUpdate::AlterToy(toy)))
            .is_err()
        {
            warn!("Couldn't apply reloaded toy settings: the toy handler has stopped");
        }
    }
    match vc_lock.toy_manager_mut().sync_frontend(true) {
        Ok(saved) => {
            for toy in saved {
                emit_toy_event(app_handle, FeToyEvent::Update(toy));
            }
        }
        Err(e) => warn!("Couldn't reload saved toys' settings: {:?}", e),
    }
    emit_toy_event(app_handle, FeToyEvent::Reloaded);
}

/// Clears VRChat's saved avatar OSC configs. Returns the OSC folders that
/// were cleared (see util/vrchat_osc.rs).
pub fn native_clear_osc_config() -> Result<Vec<String>, HedonFSError> {
    crate::util::vrchat_osc::clear_osc_configs()
}

pub fn native_simulate_device_feature(
    vc_state: tauri::State<'_, VCStateMutex>,
    toy_id: u32,
    feature_index: u32,
    feature_type: FeVCFeatureType,
    float_level: f64,
    stop: bool,
) {
    let vc_toys = {
        let vc_lock = vc_state.0.lock();
        vc_lock.toy_manager().online_toys.clone()
    };

    let toy = match vc_toys.get(&toy_id) {
        Some(toy) => toy,
        None => return,
    }
    .clone();

    // Need to filter between ScalarCmd's and non ScalarCmd's
    for feature in toy.parsed_toy_features.features {
        // Check that feature index and feature type are the same.
        // Have to do this due to feature type separation between FE and BE. And buttplug IO mixing scalar rotator and normal rotator commands.
        // Could make this a bit simpler by creating ScalarTYPE types and converting their names in the frontend.
        if feature.feature_index == feature_index
            && (feature.feature_type == feature_type
                || feature.feature_type == VCFeatureType::ScalarRotator
                    && feature_type == FeVCFeatureType::Rotator)
        {
            let handle_clone = toy.device_handle.clone();
            {
                let vc_lock = vc_state.0.lock();
                // Add stop flag bc FE invoke simulation: diff between stop & idle.
                if stop {
                    debug!("Stopping toy feature.");
                    // Sleep to allow the Alter Toy to populate the runtime before sending the stop command
                    thread::sleep(Duration::from_millis(500));
                    vc_lock.async_rt.spawn(handle_clone.stop());
                } else {
                    debug!("Sending simulate command!");
                    vc_lock.async_rt.spawn(command_toy(
                        handle_clone,
                        toy.layout.clone(),
                        feature.feature_type,
                        float_level,
                        feature.feature_index,
                        feature.flip_input_float,
                        feature.feature_levels,
                        vc_lock.safety.clone(),
                    ));
                }
            }
            return;
        }
    }
}

/* Leaving this here in case of future use
 *
pub fn native_simulate_feature_osc_input(vc_state: tauri::State<'_, VCStateMutex>, simulated_param_address: String, simulated_param_value: f32) {

    let osc_buf = match encoder::encode(&OscPacket::Message(OscMessage {
        addr: simulated_param_address.clone(),
        args: vec![OscType::Float(simulated_param_value)],
    })) {
        Ok(buf) => buf,
        Err(_e) => return,
    };

    let simulation_sock = match UdpSocket::bind((Ipv4Addr::UNSPECIFIED, 0)) {
        Ok(sim_sock) => sim_sock,
        Err(_e) => return,
    };

    let self_osc_bind_address = {
        let vc_config = vc_state.0.lock();
        vc_config.config.networking.bind
    };

    let _ = simulation_sock.send_to(&osc_buf, self_osc_bind_address);
    std::thread::sleep(std::time::Duration::from_secs(1));

    let osc_buf = match encoder::encode(&OscPacket::Message(OscMessage {
        addr: simulated_param_address,
        args: vec![OscType::Float(0.0)],
    })) {
        Ok(buf) => buf,
        Err(_e) => return,
    };

    let _ = simulation_sock.send_to(&osc_buf, self_osc_bind_address);
}
 *
 */

#[cfg(test)]
mod reset_tests {
    use super::*;
    use crate::osc::OscMode;

    #[test]
    fn reset_restores_defaults_but_keeps_the_oscquery_port() {
        let mut current = HedonConfig::default();
        current.networking.mode = Some(OscMode::Manual);
        current.networking.bind = "127.0.0.1:9101".parse().unwrap();
        current.networking.oscquery_port = Some(10042);
        current.master_intensity = 0.3;
        current.theme = "other".to_owned();
        current.sidebar_collapsed = true;

        let reset = reset_config(&current);
        assert_eq!(reset.networking.mode(), OscMode::OscQuery);
        assert_eq!(
            reset.networking.bind,
            HedonConfig::default().networking.bind
        );
        assert_eq!(reset.networking.oscquery_port, Some(10042));
        assert_eq!(reset.master_intensity, 1.0);
        assert_eq!(reset.theme, HedonConfig::default().theme);
        assert!(!reset.sidebar_collapsed);
    }

    #[test]
    fn reset_keeps_the_saved_intiface_addresses() {
        let mut current = HedonConfig::default();
        current.toy_connection = ToyConnection::Intiface {
            address: "ws://192.168.1.20:12345".into(),
        };
        current.intiface_addresses = vec![SavedAddress {
            address: "ws://192.168.1.20:12345".into(),
            name: "Phone".into(),
        }];

        let reset = reset_config(&current);
        assert_eq!(reset.toy_connection, ToyConnection::Local);
        assert_eq!(reset.intiface_addresses, current.intiface_addresses);
    }
}
