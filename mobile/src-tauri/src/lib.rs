//! The iOS shell of the fc-downloader phone app (docs/spec/mobile.md): the web
//! UI in mobile/ plus the native pieces it uses.

mod connection;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        // Requests to the PC (https://*.ts.net, see capabilities/default.json)
        // go out from here, so the web view's cross-origin rules don't apply.
        .plugin(tauri_plugin_http::init())
        // fcdl://pair?... links (the PC's QR scanned with the iPhone camera).
        .plugin(tauri_plugin_deep_link::init())
        // "A download finished" while the app is open.
        .plugin(tauri_plugin_notification::init());
    // Scanning the PC's QR inside the app (mobile only).
    #[cfg(mobile)]
    let builder = builder.plugin(tauri_plugin_barcode_scanner::init());
    builder
        .invoke_handler(tauri::generate_handler![
            connection::connection_load,
            connection::connection_save,
            connection::connection_clear
        ])
        .run(tauri::generate_context!())
        .expect("error while running the fc-downloader phone app");
}
