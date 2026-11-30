//! The paired PC's URL and this phone's device token (JSON, see
//! mobile/src/platform.ts), kept in the OS credential store - the iOS
//! Keychain - instead of the web view's storage.
//! VERIFY (iOS): read / write / delete on a device.

use keyring::Entry;

const SERVICE: &str = "app.fcdownloader.mobile";
const ACCOUNT: &str = "pc-connection";
/// Far above a URL plus a token; refuses anything unexpected.
const MAX_LEN: usize = 4096;

fn entry() -> Result<Entry, String> {
    Entry::new(SERVICE, ACCOUNT).map_err(|e| e.to_string())
}

/// The saved connection, or None when there is none.
#[tauri::command]
pub fn connection_load() -> Result<Option<String>, String> {
    match entry()?.get_password() {
        Ok(v) => Ok(Some(v)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
pub fn connection_save(value: String) -> Result<(), String> {
    if value.is_empty() || value.len() > MAX_LEN {
        return Err("invalid connection".into());
    }
    entry()?.set_password(&value).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn connection_clear() -> Result<(), String> {
    match entry()?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}
