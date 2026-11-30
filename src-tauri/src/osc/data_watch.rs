/*
 * Notices when VRChat is running but none of its OSC data reaches VibeCheck.
 *
 * OSCQuery can look fine (VRChat finds VibeCheck, VibeCheck finds VRChat)
 * while nothing arrives on VibeCheck's port, e.g. because VRChat only sends
 * to its default port. Each listening session starts a watch. Once a message
 * arrives, the state is Receiving until VRChat goes away; a VRChat that was
 * never found over OSCQuery can't be seen going away.
 *
 * VRChat only sends a parameter when it changes, so silence alone proves
 * nothing: someone standing still may have nothing to send. Once VRChat has
 * been found for GRACE, the watch looks for signs that it does have
 * something to send:
 *
 * - avatar messages on VRChat's default port, while automatic mode holds it
 *   (osc/oscquery.rs), or
 * - values that VRChat changes as people move and talk (WATCHED), read from
 *   its OSCQuery server, differing between two reads.
 *
 * After SIGNS_NEEDED of those, with nothing received, the state becomes
 * NotArriving and the app shows a warning. It clears when a
 * message arrives, VRChat goes away, or VibeCheck is turned off.
 */

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;

use log::{info, warn};
use parking_lot::Mutex;
use tauri::AppHandle;
use tokio::time::Instant;
use vibecheck_core::{Diagnostics, ModuleInstanceId};
use vrcoscquery::{discovery, Endpoint};

use super::avatar_catalog::AvatarCatalog;
use super::oscquery::OscQuery;
use crate::frontend::frontend_types::{FeCoreEvent, FeOscData};
use crate::vcore::ipc::emit_plane::emit_core_event;

/// The diagnostics log module and label.
const LOG_MODULE: &str = "osc";
const LOG_LABEL: &str = "OSC data";

/// How often the watch checks whether anything arrived.
const CHECK_EVERY: Duration = Duration::from_secs(1);

/// How long VRChat must have been found before silence is looked into (it
/// may still be finding VibeCheck, or loading).
const GRACE: Duration = Duration::from_secs(15);

/// How often to look for a sign that VRChat has data to send.
const SIGN_EVERY: Duration = Duration::from_secs(3);

/// How many signs, with nothing received in between, before warning.
const SIGNS_NEEDED: u8 = 3;

/// How long reading the WATCHED values may take in all.
const READ_TIMEOUT: Duration = Duration::from_secs(3);

/// Values VRChat gives every avatar that change as people move and talk.
/// One small request each.
const WATCHED: [&str; 7] = [
    "VelocityX",
    "VelocityZ",
    "AngularY",
    "Upright",
    "Voice",
    "GestureLeftWeight",
    "GestureRightWeight",
];

/// Shared by the session and the app. Cheap to clone.
#[derive(Clone, Default)]
pub struct OscDataWatch {
    state: Arc<Mutex<State>>,
}

struct State {
    data: FeOscData,
    /// Bumped when a session starts or ends, so an old session's watch can't
    /// change anything.
    session: u64,
}

impl Default for State {
    fn default() -> Self {
        Self {
            data: FeOscData::Off,
            session: 0,
        }
    }
}

/// Tells a session's watch that OSC arrived.
#[derive(Clone, Default)]
pub struct Received(Arc<AtomicBool>);

impl Received {
    pub fn note(&self) {
        self.0.store(true, Ordering::Relaxed);
    }

    /// Whether any arrived since the last call.
    fn take(&self) -> bool {
        self.0.swap(false, Ordering::Relaxed)
    }
}

impl OscDataWatch {
    pub fn data(&self) -> FeOscData {
        self.state.lock().data
    }

    /// A session started: watches its messages (`received`) until it ends.
    pub async fn run(
        &self,
        received: Received,
        oscquery: OscQuery,
        catalog: AvatarCatalog,
        diagnostics: Diagnostics,
        app_handle: AppHandle,
    ) {
        let session = {
            let mut state = self.state.lock();
            state.session += 1;
            state.session
        };
        let module = ModuleInstanceId::new(LOG_MODULE);
        let log = |message: &'static str| {
            diagnostics.log(&module, LOG_LABEL, move || message.to_owned());
        };
        self.set(session, FeOscData::Waiting, &app_handle);

        let presence = catalog.presence();
        let mut check = Check::default();
        let mut last_values: Option<Vec<Option<String>>> = None;
        let mut last_sign = Instant::now();
        loop {
            tokio::time::sleep(CHECK_EVERY).await;
            let now = Instant::now();

            let mut sign = false;
            if check.looking(now) && now.duration_since(last_sign) >= SIGN_EVERY {
                last_sign = now;
                sign = oscquery.default_port_data_within(SIGN_EVERY);
                match catalog.vrchat() {
                    Some(endpoint) if !sign => {
                        let values = read_watched(&endpoint).await;
                        sign = differ(last_values.as_deref(), &values);
                        last_values = Some(values);
                    }
                    _ => last_values = None,
                }
            }

            let found = *presence.borrow();
            let data = check.step(now, received.take(), found, sign);
            if self.set(session, data, &app_handle) {
                match data {
                    FeOscData::NotArriving => {
                        warn!("VRChat is running, but none of its OSC data has arrived");
                        log("VRChat is running, but none of its OSC data has arrived");
                    }
                    FeOscData::Receiving => info!("OSC data is arriving"),
                    _ => {}
                }
            }
        }
    }

    /// The session ended.
    pub fn stop(&self, app_handle: &AppHandle) {
        {
            let mut state = self.state.lock();
            state.session += 1;
            state.data = FeOscData::Off;
        }
        emit_core_event(app_handle, FeCoreEvent::OscData(FeOscData::Off));
    }

    /// Sets the state for `session`, telling the window if it changed.
    /// Returns whether it did.
    fn set(&self, session: u64, data: FeOscData, app_handle: &AppHandle) -> bool {
        {
            let mut state = self.state.lock();
            if state.session != session || state.data == data {
                return false;
            }
            state.data = data;
        }
        emit_core_event(app_handle, FeCoreEvent::OscData(data));
        true
    }
}

/// Decides what a session's OSC data is doing (see the top of this file).
#[derive(Default)]
struct Check {
    /// Since when VRChat has been found, while it is.
    found_since: Option<Instant>,
    signs: u8,
    /// Whether anything arrived since VRChat was found (or at all, while
    /// it's never been found).
    receiving: bool,
}

impl Check {
    /// Whether to look for signs that VRChat has data to send.
    fn looking(&self, now: Instant) -> bool {
        !self.receiving
            && self.signs < SIGNS_NEEDED
            && self
                .found_since
                .is_some_and(|since| now.duration_since(since) >= GRACE)
    }

    fn step(&mut self, now: Instant, received: bool, found: bool, sign: bool) -> FeOscData {
        if found {
            self.found_since.get_or_insert(now);
        } else if self.found_since.is_some() {
            // VRChat went away: start over
            *self = Self::default();
            return FeOscData::Waiting;
        }
        self.receiving |= received;
        if self.receiving {
            return FeOscData::Receiving;
        }
        if sign && self.looking(now) {
            self.signs += 1;
        }
        if self.signs >= SIGNS_NEEDED {
            FeOscData::NotArriving
        } else {
            FeOscData::Waiting
        }
    }
}

/// The WATCHED values, as text. `None` for ones that couldn't be read.
async fn read_watched(endpoint: &Endpoint) -> Vec<Option<String>> {
    let read = async {
        let mut values = Vec::with_capacity(WATCHED.len());
        for name in WATCHED {
            let path = format!("/avatar/parameters/{name}");
            let value = match discovery::node(endpoint, &path, READ_TIMEOUT).await {
                Ok(node) => node.value().map(|value| format!("{value:?}")),
                Err(_) => None,
            };
            values.push(value);
        }
        values
    };
    tokio::time::timeout(READ_TIMEOUT, read)
        .await
        .unwrap_or_default()
}

/// Whether any value read both times changed.
fn differ(before: Option<&[Option<String>]>, after: &[Option<String>]) -> bool {
    before.is_some_and(|before| {
        before
            .iter()
            .zip(after)
            .any(|(a, b)| a.is_some() && b.is_some() && a != b)
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Found at `start`, past the grace period.
    fn after_grace() -> (Check, Instant) {
        let start = Instant::now();
        let mut check = Check::default();
        check.step(start, false, true, false);
        (check, start + GRACE)
    }

    #[test]
    fn silence_alone_never_warns() {
        let (mut check, now) = after_grace();
        for s in 0..600 {
            let data = check.step(now + Duration::from_secs(s), false, true, false);
            assert_eq!(data, FeOscData::Waiting);
        }
    }

    #[test]
    fn signs_that_vrchat_has_data_warn_after_a_few() {
        let (mut check, now) = after_grace();
        for _ in 1..SIGNS_NEEDED {
            assert_eq!(check.step(now, false, true, true), FeOscData::Waiting);
        }
        assert_eq!(check.step(now, false, true, true), FeOscData::NotArriving);
        // Stays until something changes
        assert!(!check.looking(now));
        assert_eq!(check.step(now, false, true, false), FeOscData::NotArriving);
        assert_eq!(check.step(now, true, true, false), FeOscData::Receiving);
    }

    #[test]
    fn signs_before_the_grace_period_dont_count() {
        let start = Instant::now();
        let mut check = Check::default();
        for s in 0..GRACE.as_secs() {
            let data = check.step(start + Duration::from_secs(s), false, true, true);
            assert_eq!(data, FeOscData::Waiting);
        }
        assert_eq!(check.signs, 0);
    }

    #[test]
    fn vrchat_going_away_clears_it_and_starts_over() {
        let (mut check, now) = after_grace();
        for _ in 0..SIGNS_NEEDED {
            check.step(now, false, true, true);
        }
        assert_eq!(check.step(now, false, false, false), FeOscData::Waiting);
        assert_eq!(check.step(now, false, true, true), FeOscData::Waiting);
        assert!(!check.looking(now));
    }

    #[test]
    fn receiving_lasts_until_vrchat_goes_away() {
        let (mut check, now) = after_grace();
        assert_eq!(check.step(now, true, true, false), FeOscData::Receiving);
        // Nothing to send for a while
        assert_eq!(check.step(now, false, true, true), FeOscData::Receiving);
        assert!(!check.looking(now));
        assert_eq!(check.step(now, true, false, false), FeOscData::Waiting);
        // Data can arrive before VRChat is found again
        assert_eq!(check.step(now, true, false, false), FeOscData::Receiving);
        assert_eq!(check.step(now, false, true, false), FeOscData::Receiving);
    }

    #[test]
    fn receiving_works_without_finding_vrchat() {
        let now = Instant::now();
        let mut check = Check::default();
        assert_eq!(check.step(now, false, false, false), FeOscData::Waiting);
        assert_eq!(check.step(now, true, false, false), FeOscData::Receiving);
        assert_eq!(check.step(now, false, false, false), FeOscData::Receiving);
    }

    #[test]
    fn only_values_read_both_times_can_differ() {
        let v = |s: &str| Some(s.to_owned());
        assert!(!differ(None, &[v("1")]));
        assert!(!differ(Some(&[v("1"), None]), &[v("1"), v("2")]));
        assert!(!differ(Some(&[v("1")]), &[]));
        assert!(differ(Some(&[v("1"), v("2")]), &[v("1"), v("3")]));
    }
}
