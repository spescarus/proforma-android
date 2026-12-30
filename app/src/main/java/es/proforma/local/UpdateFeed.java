package es.proforma.local;

import java.io.*;
import java.net.URL;
import java.security.MessageDigest;
import javax.net.ssl.HttpsURLConnection;

/** Fixed public endpoint. A feed cannot point the updater at an arbitrary URL. */
final class UpdateFeed {
    static final String BASE = "https://raw.githubusercontent.com/spescarus/proforma-android/";
    final int code;
    final String version, commit, sha256;

    UpdateFeed(int code, String version, String commit, String sha256) throws IOException {
        if (code <= 0 || !version.matches("[0-9]+[.][0-9]+([.][0-9]+)?")
                || !commit.matches("[0-9a-f]{40}") || !sha256.matches("[0-9a-f]{64}")) {
            throw new IOException("Malformed release");
        }
        this.code = code;
        this.version = version;
        this.commit = commit;
        this.sha256 = sha256;
    }

    boolean newerThan(long installed) { return code > installed; }

    String path() { return commit + "/Proforma-" + version + ".apk"; }

    static String readManifest() throws Exception {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        get("main/release.json", bytes, 32768);
        return bytes.toString("UTF-8");
    }

    void download(File file) throws Exception {
        try (FileOutputStream out = new FileOutputStream(file)) {
            String actual = get(path(), out, 32 * 1024 * 1024);
            if (!sha256.equals(actual)) throw new IOException("APK checksum mismatch");
        }
    }

    private static String get(String path, OutputStream out, int limit) throws Exception {
        HttpsURLConnection http = (HttpsURLConnection) new URL(BASE + path).openConnection();
        try {
            http.setConnectTimeout(10000);
            http.setReadTimeout(20000);
            http.setInstanceFollowRedirects(false);
            http.setUseCaches(false);
            if (http.getResponseCode() != 200) throw new IOException("Update unavailable");
            try (InputStream input = http.getInputStream()) {
                return copy(input, out, limit);
            }
        } finally { http.disconnect(); }
    }

    static String copy(InputStream input, OutputStream out, int limit) throws Exception {
        MessageDigest hash = MessageDigest.getInstance("SHA-256");
        byte[] buffer = new byte[16384];
        int n;
        while ((n = input.read(buffer)) != -1) {
            limit -= n;
            if (limit < 0 || Thread.currentThread().isInterrupted()) throw new IOException();
            hash.update(buffer, 0, n);
            out.write(buffer, 0, n);
        }
        StringBuilder hex = new StringBuilder();
        for (byte b : hash.digest()) hex.append(String.format(java.util.Locale.ROOT, "%02x", b & 255));
        return hex.toString();
    }
}
