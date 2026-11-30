// Desktop runs are for development only; the app is built for iOS.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    fc_downloader_mobile_lib::run()
}
