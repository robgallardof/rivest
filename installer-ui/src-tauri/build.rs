fn main() {
    println!("cargo:rerun-if-env-changed=RIVET_INSTALLER_PAYLOAD");
    tauri_build::build()
}
