export const LISTEN = {
  CORE_EVENT: "fe_core_event",
  TOY_EVENT: "fe_toy_event",
  ERROR: "fe_error",
  DIAGNOSTICS: "fe_diagnostics",
  AVATAR: "fe_avatar_event",
} as const;

export const INVOKE = {
  ALTER_TOY: "alter_toy",
  CLEAR_OSC_CONFIG: "clear_osc_config",
  SIMULATE_TOY_FEATURE: "simulate_device_feature",
  VERSION: "vibecheck_version",
  UPDATER_ENABLED: "vibecheck_updater_enabled",
  GET_TOY_CONNECTION: "get_toy_connection",
  SET_TOY_CONNECTION: "set_toy_connection",
  SET_SAVED_INTIFACE_ADDRESSES: "set_saved_intiface_addresses",
  START_SCAN: "vibecheck_start_bt_scan",
  STOP_SCAN: "vibecheck_stop_bt_scan",
  ENABLE: "vibecheck_enable",
  DISABLE: "vibecheck_disable",
  GET_CONFIG: "get_vibecheck_config",
  SET_CONFIG: "set_vibecheck_config",
  RESET_CONFIG: "reset_vibecheck_config",
  OPEN_BROWSER: "open_default_browser",
  OFFLINE_SYNC: "sync_offline_toys",
  REMOVE_OFFLINE_TOY: "remove_offline_toy",
  PANIC_STOP: "panic_stop",
  PANIC_RESUME: "panic_resume",
  GET_PANIC_STATE: "get_panic_state",
  SET_DIAGNOSTICS_ENABLED: "set_diagnostics_enabled",
  GET_OSCQUERY_STATUS: "get_oscquery_status",
  SET_DEFAULT_PORT_LET_GO: "set_default_port_let_go",
  OPEN_LOG_FOLDER: "open_log_folder",
  GET_AVATAR_CATALOG: "get_avatar_catalog",
  REFRESH_AVATAR_CATALOG: "refresh_avatar_catalog",
  CHECK_FEATURE: "check_feature",
} as const;

/** Global hotkey for the panic stop (registered by the backend) */
export const PANIC_HOTKEY = "Ctrl+Alt+P";

export const OSC = {
  PARAM_PREFIX: "/avatar/parameters/",
  DATA_PREFIX: "vibecheck/osc_data/",
} as const;

export const TOOLTIP = {
  VrChatGroup: {
    text: "Vibecheck VRChat Group",
    link: "VRChatGroup",
  },
  Discord: {
    text: "Vibecheck Discord",
    link: "Discord",
  },
  Github: {
    text: "Vibecheck Github",
    link: "Github",
  },
  Enabled: {
    text: "Enable/Disable this feature.",
    link: "",
  },
  OSC_Data: {
    text: "If vibecheck should send OSC data to VRChat",
    link: "ToyOptions",
  },
  Anatomy: {
    text: "Anatomy types can be used as a category filter to disable/enable multiple toys at the same time from VRChat using the VibeCheck OSC API",
    link: "ToyOptions",
  },
  InputProcessor: {
    text: "Choose the way VibeCheck processes input. Example: If your avatar is using SPS and you want VibeCheck to interact with it, switch to SPS.",
    link: "FeatureOptions",
  },
  InputFilter: {
    text: "Pick which SPS sockets, plugs and touch zones drive this feature. A zone is used if its name (such as the socket's menu label) contains any of the tags. If no tags are set then all SPS interaction will be used. Tags don't apply to TPS.",
    link: "FeatureOptions",
  },
  LinearSpeed: {
    text: "Linear positional duration speed in milliseconds. Speed is determined by the toy itself, this is only requested speed.",
    link: "FeatureOptions",
  },
  FlipInput: {
    text: "Some toys use a flipped float input. Enable this if your toy seems to do the opposite motor level you were expecting.",
    link: "FeatureOptions",
  },
  Idle: {
    text: "Set the idle motor speed for this feature. Idle activates when there is no input. Your set idle speed won't activate until you send at least one float value in the valid min/max range you have set.",
    link: "FeatureOptions",
  },
  Range: {
    text: "The minimum/maximum motor speed that will be sent to the feature's motor.",
    link: "FeatureOptions",
  },
  Smooth: {
    text: "This smooths the float input by queueing the amount set with the slider, then transforming them into one value to send instead. If you aren't sending a lot of floats rapidly over OSC you probably want this disabled completely.",
    link: "",
  },
  Rate: {
    text: "How quickly Rate mode winds down once you stop moving. Higher stops sooner, lower lingers.",
    link: "",
  },
  RateSensitivity: {
    text: "How strongly stroke speed turns into power in Rate mode. At 1, about one full in-and-out stroke per second is full power. Raise it if you need to move faster than you'd like to reach full power.",
    link: "",
  },
  Constant: {
    text: "The intensity your toy will activate when you have constant mode enabled.",
    link: "",
  },
  Simulate: {
    text: "Test feature power level.",
    link: "FeatureOptions",
  },
  OSC_Bind: {
    text: "Where VibeCheck listens for VRChat's OSC (Default: 127.0.0.1:9001)",
    link: "",
  },
  OSC_Remote: {
    text: "Where VibeCheck sends OSC to VRChat, e.g. battery levels (Default: 127.0.0.1:9000)",
    link: "",
  },
  OSC_Send: {
    text: "OSC Send Port (Default: 127.0.0.1:9000)",
    link: "",
  },
  ToyConnection: {
    text: "How VibeCheck reaches your toys. Bluetooth: this computer's own Bluetooth (and the Lovense USB dongle). Intiface Central: through the Intiface Central app on this computer or your phone, for computers without Bluetooth. Switching disconnects the toys on the old connection.",
    link: "IntifaceCentral",
  },
  IntifaceAddress: {
    text: "Intiface Central's server address, shown in the app once you press Start Server, e.g. 192.168.1.20:12345 (a phone on your Wi-Fi) or 127.0.0.1:12345 (this computer). Use it on a network you trust.",
    link: "IntifaceCentral",
  },
  ScanLength: {
    text: "How long looking for toys runs before it stops by itself. Toys show up as soon as they connect, so you can stop early. Also applies to Scan On Disconnect.",
    link: "",
  },
  ScanOnDisconnect: {
    text: "Automatically start scanning when a toy disconnects.",
    link: "",
  },
  AutoEnableOnScan: {
    text: "Turn VibeCheck on automatically when you press the button to look for toys. When off, you need to turn VibeCheck on first.",
    link: "",
  },
  MinimizeOnExit: {
    text: "Minimize VibeCheck instead of exiting.",
    link: "",
  },
  DesktopNotifications: {
    text: "Notifications for toy connect and disconnect.",
    link: "",
  },
  AdvancedToy: {
    text: "Open the toy settings strip (OSC data, anatomy, update rate) by default when viewing a toy",
    link: "",
  },
  PanicStop: {
    text: "Stop every toy right now. They stay stopped until you press Resume. Also: Ctrl+Alt+P anywhere, or the vibecheck/api/panic avatar parameter.",
    link: "",
  },
  OscMode: {
    text: "Automatic: VibeCheck picks its own port and VRChat finds it over OSCQuery, so it doesn't clash with other OSC apps. Manual: set the addresses yourself (9001 and 9000 by default).",
    link: "",
  },
  MasterIntensity: {
    text: "Scales every toy's strength, keeping the full range: at 60%, full power becomes 60% and half power becomes 30%. Also applies to the Test button.",
    link: "",
  },
  AdvancedFeature: {
    text: "Expand the Advanced section of feature settings (idle speed, flip input, smoothing) by default",
    link: "",
  },
  ToyUpdateRate: {
    text: "Set how frequently to send Bluetooth updates to this toy (in Hz). Higher values will feel more responsive but use more bandwidth and battery. However higher values may also make your toy more unstable.",
    link: "ToyOptions",
  },
} as const;
