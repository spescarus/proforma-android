package es.proforma.local;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.widget.Toast;
import java.io.File;
import java.io.IOException;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

/** Only the native updater has network access. No WebView data goes into requests. */
final class AppUpdates {
    static final int SETTINGS = 51;
    private static final long INTERVAL = 6L * 60 * 60 * 1000;
    private final Activity host;
    private final SharedPreferences prefs;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final PackageInfo installed;
    private boolean busy, spanish, foreground;
    private AlertDialog dialog;
    private UpdateFeed waiting;

    @SuppressWarnings("deprecation")
    AppUpdates(Activity host) {
        this.host = host;
        prefs = host.getSharedPreferences("updates", Activity.MODE_PRIVATE);
        try {
            installed = host.getPackageManager().getPackageInfo(host.getPackageName(), PackageManager.GET_SIGNATURES);
        } catch (PackageManager.NameNotFoundException e) { throw new IllegalStateException(e); }
    }

    String version() { return installed.versionName; }
    void foreground(boolean active) { foreground = active; }
    void close() {
        worker.shutdownNow();
        if (dialog != null) dialog.dismiss();
    }

    private String t(String es, String en) { return spanish ? es : en; }
    private void toast(String message) { Toast.makeText(host, message, Toast.LENGTH_LONG).show(); }
    private boolean visible() { return foreground && !host.isFinishing() && !host.isDestroyed(); }
    @SuppressWarnings("deprecation")
    private long code(PackageInfo info) {
        return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
    }

    void check(boolean manual, boolean es) {
        if (!visible() || busy || (dialog != null && dialog.isShowing())) return;
        long remaining = prefs.getLong("next", 0) - System.currentTimeMillis();
        if (!manual && remaining > 0 && remaining <= INTERVAL) return;
        spanish = es;
        busy = true;
        if (manual) toast(t("Buscando actualizaciones…", "Checking for updates…"));
        worker.execute(() -> {
            try {
                JSONObject json = new JSONObject(UpdateFeed.readManifest());
                UpdateFeed next = new UpdateFeed(json.getInt("versionCode"), json.getString("version"),
                        json.getString("downloads"), json.getString("sha256"));
                String notes = json.getJSONObject("notes").getString(es ? "es" : "en");
                host.runOnUiThread(() -> {
                    busy = false;
                    if (!visible()) return;
                    postpone(INTERVAL);
                    if (next.newerThan(code(installed))) offer(next, notes);
                    else if (manual) toast(t("Ya tienes la última versión.", "Proforma is up to date."));
                });
            } catch (Exception e) {
                host.runOnUiThread(() -> {
                    busy = false;
                    postpone(15 * 60 * 1000L);
                    if (manual && visible()) toast(t("No se pudo comprobar la versión. Inténtalo más tarde.",
                            "Could not check for updates. Try again later."));
                });
            }
        });
    }

    private void postpone(long delay) {
        prefs.edit().putLong("next", System.currentTimeMillis() + delay).apply();
    }

    private void offer(UpdateFeed next, String notes) {
        dialog = new AlertDialog.Builder(host)
            .setTitle(t("Actualización disponible", "Update available"))
            .setMessage("Proforma " + version() + " → " + next.version + "\n\n" + notes
                    + t("\n\nGuarda los cambios antes de instalar.", "\n\nSave any changes before installing."))
            .setNegativeButton(t("Más tarde", "Later"), null)
            .setPositiveButton(t("Descargar", "Download"), (d, which) -> download(next))
            .show();
    }

    @SuppressWarnings("deprecation")
    private void verify(File file, UpdateFeed next) throws IOException {
        // GET_SIGNATURES is also available on Android 8. Require an exact signer match.
        PackageInfo apk = host.getPackageManager().getPackageArchiveInfo(
                file.getPath(), PackageManager.GET_SIGNATURES);
        if (apk == null || !installed.packageName.equals(apk.packageName)
                || code(apk) != next.code || !next.newerThan(code(installed))
                || !next.version.equals(apk.versionName)
                || installed.signatures == null || installed.signatures.length == 0
                || !Arrays.equals(installed.signatures, apk.signatures)) {
            throw new IOException("Unexpected update");
        }
    }

    private void download(UpdateFeed next) {
        busy = true;
        AlertDialog progress = new AlertDialog.Builder(host).setTitle("Proforma " + next.version)
                .setMessage(t("Descargando y verificando…", "Downloading and verifying…"))
                .setNegativeButton(t("Cancelar", "Cancel"), null).show();
        dialog = progress;
        worker.execute(() -> {
            boolean success = false;
            File partial = null;
            try {
                partial = File.createTempFile("update-", ".apk", host.getCacheDir());
                next.download(partial);
                verify(partial, next);
                success = partial.renameTo(UpdateProvider.apk(host));
            } catch (Exception ignored) {
                // A failed download never opens the installer.
            } finally {
                if (partial != null) partial.delete();
            }
            boolean ready = success;
            host.runOnUiThread(() -> {
                busy = false;
                if (!progress.isShowing()) return;
                progress.dismiss();
                if (!visible()) return;
                if (ready) confirm(next);
                else toast(t("No se pudo descargar o verificar la actualización.",
                        "Could not download or verify the update."));
            });
        });
    }

    private void confirm(UpdateFeed next) {
        boolean allowed = host.getPackageManager().canRequestPackageInstalls();
        String message = allowed
                ? t("Confirma la actualización en Android.", "Confirm the update in Android.")
                : t("Android necesita tu permiso para instalar actualizaciones desde Proforma. Actívalo y vuelve aquí.",
                    "Android needs your permission to install updates from Proforma. Allow this source, then return here.");
        dialog = new AlertDialog.Builder(host).setTitle("Proforma " + next.version)
            .setMessage(message).setNegativeButton(t("Cancelar", "Cancel"), null)
            .setPositiveButton(allowed ? t("Instalar", "Install") : t("Ajustes", "Settings"), (d, which) -> {
                if (allowed) { install(); return; }
                waiting = next;
                try {
                    host.startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:" + host.getPackageName())), SETTINGS);
                } catch (RuntimeException e) {
                    waiting = null;
                    toast(t("No se pueden abrir los ajustes.", "Could not open settings."));
                }
            }).show();
    }

    void settingsReturned() {
        if (waiting == null) return;
        waiting = null;
        if (host.getPackageManager().canRequestPackageInstalls()) install();
        else toast(t("Instalación cancelada.", "Installation cancelled."));
    }

    private void install() {
        try {
            if (!UpdateProvider.apk(host).isFile()) throw new IOException();
            host.startActivity(new Intent(Intent.ACTION_VIEW)
                    .setDataAndType(UpdateProvider.URI, UpdateProvider.MIME)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
        } catch (Exception e) {
            toast(t("No se pudo abrir el instalador.", "Could not open the installer."));
        }
    }
}
