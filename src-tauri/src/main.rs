#![cfg_attr(
    all(not(debug_assertions), target_os = "windows"),
    windows_subsystem = "windows"
)]

fn main() {
    hedon_lib::run(tauri::generate_context!(), hedon_lib::Extensions::default());
}
