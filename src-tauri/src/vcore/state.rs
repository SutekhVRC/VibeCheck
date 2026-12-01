use crate::util::toy_service::{self, ToyConnection, ToyServiceStatus};
use buttplug_client::ButtplugClient;
use log::{error as logerr, info, warn};
use parking_lot::Mutex;
use std::sync::Arc;
use tauri::AppHandle;
use tokio::runtime::Runtime;
use tokio::sync::{mpsc::unbounded_channel, mpsc::UnboundedReceiver, mpsc::UnboundedSender};
use tokio::task::JoinHandle;

use crate::error_signal_handler::reporter::{notice_handler, ErrorReporter, Notice};
use crate::error_signal_handler::{ErrorSource, VibeCheckError};
use crate::osc::avatar_catalog::AvatarCatalog;
use crate::osc::data_watch::OscDataWatch;
use crate::osc::logic::{toy_refresh, vc_disabled_osc_command_listen};
use crate::osc::oscquery::OscQuery;
use crate::osc::OscMode;
use crate::toy_handling::runtime::toy_management_handler::toy_management_handler;
use crate::toy_handling::toy_manager::ToyManager;
use crate::vcore::config::toy_location::ToySettingsLocations;
use crate::vcore::errors::VcoreError;

use super::config::app::VibeCheckConfig;
use super::ipc::call_plane::ToyManagementEvent;
use vibecheck_core::{Diagnostics, SafetyLayer};

pub struct VCStateMutex(pub Arc<Mutex<VibeCheckState>>);

pub enum RunningState {
    Running,
    Stopped,
}

pub struct VibeCheckState {
    pub app_handle: Option<AppHandle>,
    pub identifier: String,

    pub config: VibeCheckConfig,
    /// Shared by every listening session and the Test button, so the master
    /// intensity applies everywhere and can change while toys are running.
    pub safety: SafetyLayer,
    /// Diagnostics switch and log, shared with every listening session.
    pub diagnostics: Diagnostics,
    /// OSCQuery mode's advertising and VRChat lookup (see osc/oscquery.rs).
    pub oscquery: OscQuery,
    /// Whether VRChat's OSC data reaches VibeCheck (see osc/data_watch.rs).
    pub osc_data: OscDataWatch,
    /// The current avatar's parameters from VRChat's OSCQuery, for setup
    /// help (see osc/avatar_catalog.rs). Runs for the life of the app.
    pub avatar_catalog: AvatarCatalog,
    //pub connection_modes: ConnectionModes,
    pub bp_client: Option<ButtplugClient>,

    pub running: RunningState,
    pub core_toy_manager: Option<ToyManager>,

    /// Reports problems from background work to the user (see
    /// error_signal_handler/reporter.rs). Usable from startup; notices wait
    /// until the handler starts.
    pub reporter: ErrorReporter,
    /// Taken by `notice_handler_start`.
    notices: Option<UnboundedReceiver<Notice>>,
    pub notice_handler_thread: Option<JoinHandle<()>>,
    // Client Event Handler
    /// The toy service supervisor (util/toy_service.rs), which runs the
    /// client event handler for each connection.
    pub client_eh_thread: Option<JoinHandle<()>>,
    /// Sends the toy connection setting to the supervisor (switches it).
    pub toy_connection_tx: Option<tokio::sync::watch::Sender<ToyConnection>>,
    /// How the toy connection is doing, for Settings.
    pub toy_service_status: Arc<parking_lot::Mutex<ToyServiceStatus>>,
    /// The user just chose the toy connection (`set_toy_connection`): an
    /// Intiface address is remembered once it connects. Not on starting or
    /// reconnecting, so a forgotten address stays forgotten.
    pub remember_next_connection: bool,
    //Toy update handler
    pub toy_update_h_thread: Option<JoinHandle<()>>,
    // Toy Management Handler
    pub toy_management_h_thread: Option<JoinHandle<()>>,
    // Disabled listener thread handle
    pub disabled_osc_listener_h_thread: Option<JoinHandle<()>>,

    // These stay in VibeCheckState
    pub tme_recv_rx: UnboundedReceiver<ToyManagementEvent>,
    pub tme_send_tx: UnboundedSender<ToyManagementEvent>,
    // These go in TMH. Wrapped in Option so they can be moved into TMH.
    pub tme_recv_tx: Option<UnboundedSender<ToyManagementEvent>>,
    pub tme_send_rx: Option<UnboundedReceiver<ToyManagementEvent>>,
    //================================================
    pub vibecheck_state_pointer: Option<Arc<Mutex<VibeCheckState>>>,
    //================================================
    //pub toy_input_h_thread: Option<JoinHandle<()>>,
    //================================================
    // Async Runtime for toy event handlers
    pub async_rt: Runtime,
    //================================================
}

impl VibeCheckState {
    pub fn new(config: VibeCheckConfig) -> Self {
        // Toys hashmap
        //let core_toy_manager = ToyHandler::new();

        // Create async runtime for toy handling routines
        let async_rt = Runtime::new().expect("couldn't start VibeCheck's async runtime");

        // Setup channels
        let (tme_recv_tx, tme_recv_rx): (
            UnboundedSender<ToyManagementEvent>,
            UnboundedReceiver<ToyManagementEvent>,
        ) = unbounded_channel();
        let (tme_send_tx, tme_send_rx): (
            UnboundedSender<ToyManagementEvent>,
            UnboundedReceiver<ToyManagementEvent>,
        ) = unbounded_channel();

        let safety = SafetyLayer::default();
        safety.set_intensity(config.master_intensity);

        let (reporter, notices) = ErrorReporter::channel();

        let state = Self {
            app_handle: None,
            identifier: String::new(),
            config,
            safety,
            diagnostics: Diagnostics::default(),
            oscquery: OscQuery::default(),
            osc_data: OscDataWatch::default(),
            avatar_catalog: AvatarCatalog::default(),
            //connection_modes,
            bp_client: None,
            running: RunningState::Stopped,
            core_toy_manager: None,
            //======================================
            // Problems reported by background work
            reporter,
            notices: Some(notices),
            notice_handler_thread: None,

            //======================================
            // Disabled listener thread
            disabled_osc_listener_h_thread: None,
            //======================================
            // Client Event Handler
            client_eh_thread: None,
            toy_connection_tx: None,
            toy_service_status: Arc::new(parking_lot::Mutex::new(ToyServiceStatus::Connecting)),
            remember_next_connection: false,
            //client_eh_event_rx,
            //client_eh_event_tx,

            //======================================
            // Toy update handler
            toy_update_h_thread: None,

            //======================================
            // Toy Management Handler
            toy_management_h_thread: None,
            tme_recv_rx,
            tme_send_tx,

            tme_recv_tx: Some(tme_recv_tx),
            tme_send_rx: Some(tme_send_rx),

            vibecheck_state_pointer: None,

            //======================================
            // Async runtime
            async_rt,
        };

        state
    }

    /// The toy manager. main.rs creates it at startup, before the window
    /// opens and before any task or command runs.
    pub fn toy_manager(&self) -> &ToyManager {
        self.core_toy_manager
            .as_ref()
            .expect("the toy manager is created at startup, before anything uses it")
    }

    /// See [`toy_manager`](Self::toy_manager).
    pub fn toy_manager_mut(&mut self) -> &mut ToyManager {
        self.core_toy_manager
            .as_mut()
            .expect("the toy manager is created at startup, before anything uses it")
    }

    /// Starts reading the current avatar from VRChat, sending changes to the
    /// frontend. Needs the app handle.
    pub fn start_avatar_catalog(&self) {
        let Some(app_handle) = self.app_handle.clone() else {
            return;
        };
        let reload_handle = app_handle.clone();
        self.avatar_catalog.start(
            self.async_rt.handle(),
            move |state| {
                crate::vcore::ipc::emit_plane::emit_avatar_event(&app_handle, &state.into());
            },
            // Toys' settings may be kept per avatar
            move || {
                if ToySettingsLocations::given(&reload_handle) {
                    crate::vcore::ipc::call_plane::native_reload_toy_settings(&reload_handle);
                }
            },
        );
    }

    /// Starts showing reported problems in the app. Needs the app handle.
    pub fn notice_handler_start(&mut self) -> Result<(), VibeCheckError> {
        let Some(app_handle) = self.app_handle.clone() else {
            logerr!("notice_handler_start() called but no app_handle was set");
            return Err(VibeCheckError::new(
                ErrorSource::Vcore(VcoreError::NoAppHandle),
                None,
            ));
        };
        let Some(notices) = self.notices.take() else {
            warn!("notice_handler_start() called twice");
            return Ok(());
        };
        self.notice_handler_thread = Some(self.async_rt.spawn(notice_handler(
            app_handle,
            notices,
            self.diagnostics.clone(),
        )));
        Ok(())
    }

    /// `session_extensions`: an app's part in every listening session (see
    /// extensions.rs).
    pub fn start_tmh(
        &mut self,
        session_extensions: Vec<Box<dyn crate::extensions::SessionExtension>>,
    ) -> Result<(), VibeCheckError> {
        if self.app_handle.is_none() {
            logerr!("start_tmh() called but no app_handle was set");
            return Err(VibeCheckError::new(
                ErrorSource::Vcore(VcoreError::NoAppHandle),
                None,
            ));
        }

        if self.core_toy_manager.is_none() {
            logerr!("start_tmh() called but no core_toy_manager was set");
            return Err(VibeCheckError::new(
                ErrorSource::Vcore(VcoreError::NoToyManager),
                None,
            ));
        }

        self.toy_management_h_thread = Some(
            self.async_rt.spawn(toy_management_handler(
                self.tme_recv_tx
                    .take()
                    .expect("start_tmh runs once, at startup"),
                self.tme_send_rx
                    .take()
                    .expect("start_tmh runs once, at startup"),
                self.toy_manager().clone(),
                self.config.networking.clone(),
                self.safety.clone(),
                self.diagnostics.clone(),
                self.avatar_catalog.clone(),
                self.oscquery.clone(),
                self.osc_data.clone(),
                session_extensions,
                self.app_handle.clone().expect("checked above"),
            )),
        );
        info!("TMH started");
        Ok(())
    }

    pub fn start_disabled_listener(&mut self) -> Result<(), VibeCheckError> {
        if self.disabled_osc_listener_h_thread.is_some() {
            return Err(VibeCheckError::new(
                ErrorSource::Vcore(VcoreError::DisabledOscListenerThreadRunning),
                None,
            ));
        }

        self.disabled_osc_listener_h_thread = Some(
            self.async_rt.spawn(vc_disabled_osc_command_listen(
                self.app_handle
                    .clone()
                    .expect("the app handle is set at startup, before the listener starts"),
                self.config.networking.clone(),
            )),
        );
        Ok(())
    }

    pub async fn stop_disabled_listener(&mut self) {
        let Some(dol_thread) = self.disabled_osc_listener_h_thread.take() else {
            return;
        };
        dol_thread.abort();
        match dol_thread.await {
            Ok(()) => info!("DOL thread finished"),
            Err(e) => warn!("DOL thread failed to reach completion: {}", e),
        }
    }

    pub fn set_state_pointer(&mut self, vibecheck_state_pointer: Arc<Mutex<VibeCheckState>>) {
        self.vibecheck_state_pointer = Some(vibecheck_state_pointer);
    }

    pub fn set_app_handle(&mut self, app_handle: &AppHandle) {
        self.app_handle = Some(app_handle.clone());
    }

    /// Creates the toy manager. If the saved toys can't be read, VibeCheck
    /// starts without them and says so.
    pub fn init_toy_manager(&mut self) -> Result<(), VibeCheckError> {
        let Some(app_handle) = self.app_handle.clone() else {
            return Err(VibeCheckError::new(
                ErrorSource::Vcore(VcoreError::NoAppHandle),
                None,
            ));
        };
        let (toy_manager, error) = ToyManager::new(app_handle);
        if let Some(e) = error {
            self.reporter.warning(
                "toys",
                "load_saved_toys",
                format!("{e} Toys you connected before won't show under Saved until VibeCheck can read its ToyConfigs folder."),
            );
        }
        self.core_toy_manager = Some(toy_manager);
        Ok(())
    }

    /// Starts the toy service supervisor (util/toy_service.rs), which
    /// connects to the toy server the config names, runs the client event
    /// handler, and reconnects or switches as needed.
    pub fn init_ceh(&mut self) -> Result<(), VibeCheckError> {
        // Is there a supplied state pointer?
        if self.vibecheck_state_pointer.is_none() {
            return Err(VibeCheckError::new(
                ErrorSource::Vcore(VcoreError::NoStatePointer),
                None,
            ));
        }
        if self.client_eh_thread.is_some() {
            return Err(VibeCheckError::new(
                ErrorSource::Vcore(VcoreError::CehAlreadyInitialized),
                None,
            ));
        }
        let Some(app_handle) = self.app_handle.clone() else {
            return Err(VibeCheckError::new(
                ErrorSource::Vcore(VcoreError::NoAppHandle),
                None,
            ));
        };

        let (tx, rx) = tokio::sync::watch::channel(self.config.toy_connection.clone());
        self.toy_connection_tx = Some(tx);
        let ctx = toy_service::ToyServiceContext {
            state: self.vibecheck_state_pointer.clone().expect("checked above"),
            status: self.toy_service_status.clone(),
            app_handle,
            tme_send: self.tme_send_tx.clone(),
            reporter: self.reporter.clone(),
        };
        self.client_eh_thread = Some(self.async_rt.spawn(toy_service::run(ctx, rx)));
        info!("Toy service started");
        Ok(())
    }

    /// Switches the toy connection (already saved in the config). The same
    /// connection again changes nothing.
    pub fn set_toy_connection(&self, connection: ToyConnection) {
        if let Some(tx) = &self.toy_connection_tx {
            tx.send_if_modified(|current| {
                if *current == connection {
                    return false;
                }
                *current = connection;
                true
            });
        }
    }

    /*
    pub async fn destroy_ceh(&mut self) {

        if self.client_eh_thread.is_none() {
            return;
        }

        let ceh_thread = self.client_eh_thread.take().unwrap();
        ceh_thread.abort();
        match ceh_thread.await {
            Ok(()) => info!("CEH thread finished"),
            Err(e) => warn!("CEH thread failed to reach completion: {}", e),
        }
    }
    */
    pub async fn init_toy_update_handler(&mut self) {
        // Is there a supplied state pointer?
        if self.vibecheck_state_pointer.is_none() {
            return;
        }

        // Is CEH running?
        if self.client_eh_thread.is_none() {
            return;
        }

        if self.app_handle.is_none() {
            return;
        }

        self.toy_update_h_thread = Some(self.async_rt.spawn(toy_refresh(
            self.vibecheck_state_pointer.clone().expect("checked above"),
            self.app_handle.clone().expect("checked above"),
        )));
        info!("TUH thread started");
    }

    pub async fn destroy_toy_update_handler(&mut self) {
        let Some(tuh_thread) = self.toy_update_h_thread.take() else {
            return;
        };
        tuh_thread.abort();
        match tuh_thread.await {
            Ok(()) => info!("TUH thread finished"),
            Err(e) => warn!("TUH thread failed to reach completion: {}", e),
        }
    }

    /// Starts OSCQuery mode's advertising if the config is in OSCQuery mode,
    /// or stops it otherwise. Runs for the life of the app, whether
    /// VibeCheck is on or off.
    pub fn apply_oscquery(&self) {
        let networking = &self.config.networking;
        match (networking.mode(), networking.oscquery_port) {
            (OscMode::OscQuery, Some(port)) => self.oscquery.start(
                self.async_rt.handle(),
                port,
                self.diagnostics.clone(),
                self.avatar_catalog.clone(),
            ),
            _ => self.oscquery.stop(),
        }
    }

    /// Where VibeCheck sends OSC to VRChat right now: the manual remote
    /// address, or in OSCQuery mode the port VRChat advertises.
    pub fn osc_remote(&self) -> std::net::SocketAddrV4 {
        self.config.networking.remote_addr(self.oscquery.vrchat())
    }

    /// Starts the off-state listener again (or for the first time), unless
    /// VibeCheck is on: on the current address, e.g. after the connection
    /// settings changed or turning on failed. The new listener retries
    /// binding while the old one, or another app, has the port.
    pub fn restart_disabled_listener(&mut self) {
        if let RunningState::Running = self.running {
            return;
        }
        if let Some(listener) = self.disabled_osc_listener_h_thread.take() {
            listener.abort();
        }
        if let Err(e) = self.start_disabled_listener() {
            logerr!("Couldn't restart the off-state OSC listener: {:?}", e);
        }
    }
}
