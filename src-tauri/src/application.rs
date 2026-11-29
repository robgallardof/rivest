use crate::domain::{
    parse_sha256_for_asset, select_windows_update_manifest, AppUpdater, Distribution, HttpRequest,
    HttpResponse, HttpTransport, UpdateProgress,
};

pub async fn send_request(
    transport: &impl HttpTransport,
    request: HttpRequest,
) -> Result<HttpResponse, String> {
    request.validate()?;
    transport.execute(request).await
}

pub async fn install_update(
    updater: &impl AppUpdater,
    current_version: &str,
    on_progress: &(dyn Fn(UpdateProgress) + Send + Sync),
) -> Result<String, String> {
    let caps = updater.capabilities();
    if !caps.can_self_update {
        return Err(match caps.distribution {
            Distribution::Msix => {
                "Rivest was installed from Microsoft Store; updates are managed by Microsoft Store."
                    .into()
            }
            _ => "In-app updates are only available on the Windows desktop installer build.".into(),
        });
    }

    let release_json = updater.fetch_latest_release_json(current_version).await?;
    let Some(manifest) = select_windows_update_manifest(&release_json, current_version)? else {
        return Err("You are already on the latest stable release.".into());
    };

    on_progress(UpdateProgress {
        phase: "downloading".into(),
        version: manifest.version.clone(),
        downloaded_bytes: 0,
        total_bytes: manifest.size,
    });

    let sums_text = updater
        .fetch_checksums(&manifest.checksums_url, current_version)
        .await?;
    let expected_sha256 =
        parse_sha256_for_asset(&sums_text, &manifest.asset_name).ok_or_else(|| {
            format!(
                "Checksum for {} was not found in SHA256SUMS.txt",
                manifest.asset_name
            )
        })?;

    updater
        .download_verify_and_launch(&manifest, &expected_sha256, current_version, on_progress)
        .await?;

    Ok(manifest.version)
}
