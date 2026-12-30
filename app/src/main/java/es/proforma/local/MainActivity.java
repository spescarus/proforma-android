package es.proforma.local;

import android.app.Activity;
import android.content.Intent;
import android.content.ClipData;
import android.content.pm.ResolveInfo;
import android.database.Cursor;
import android.provider.ContactsContract.Contacts;
import android.provider.ContactsContract.CommonDataKinds.Phone;
import org.json.JSONObject;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.UUID;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.view.WindowInsets;
import android.webkit.*;
import java.io.*;

public class MainActivity extends Activity {
    private WebView web;
    private AppUpdates updates;
    private ValueCallback<Uri[]> picker;
    private static final int EXPORT = 1, LOGO = 2, CONTACT = 3, PHONE = 4;
    private String savingId;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        QuoteProvider.clean(this);
        if (state != null) savingId = state.getString("savingId");
        updates = new AppUpdates(this);
        web = new WebView(this);
        setContentView(web);
        if (android.os.Build.VERSION.SDK_INT >= 35) {
            web.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return insets;
            });
        }
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setBlockNetworkLoads(true);
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                Uri uri = req.getUrl();
                String path = uri.getPath();
                if ("https".equals(uri.getScheme()) && "appassets.androidplatform.net".equals(uri.getHost())
                        && path != null && path.matches("/preview/[0-9a-f-]{36}/[0-9]{1,6}")) {
                    String[] parts = path.split("/");
                    try {
                        return QuotePreview.render(QuoteProvider.file(MainActivity.this, parts[2]),
                            Integer.parseInt(parts[3]));
                    } catch (IOException | RuntimeException ignored) {
                        return new WebResourceResponse("text/plain", "UTF-8", null);
                    }
                }
                if ("https".equals(uri.getScheme()) && "appassets.androidplatform.net".equals(uri.getHost())
                        && path != null && path.matches("/[a-z.]+[.](js|css|html)")) {
                    String mime = path.endsWith(".js") ? "application/javascript"
                        : path.endsWith(".css") ? "text/css" : "text/html";
                    try {
                        return new WebResourceResponse(mime, "UTF-8", getAssets().open(path.substring(1)));
                    } catch (IOException ignored) { }
                }
                return new WebResourceResponse("text/plain", "UTF-8", null);
            }

            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb,
                                                       FileChooserParams params) {
                if (picker != null) picker.onReceiveValue(null);
                picker = cb;
                startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType("image/*"), LOGO);
                return true;
            }
        });
        web.addJavascriptInterface(new PdfBridge(), "Android");
        web.loadUrl("https://appassets.androidplatform.net/index.html");
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        state.putString("savingId", savingId);
        super.onSaveInstanceState(state);
    }

    private void fail(String action) {
        web.evaluateJavascript("onNativeError(" + JSONObject.quote(action) + ")", null);
    }

    @Override protected void onResume() {
        super.onResume();
        updates.foreground(true);
        web.evaluateJavascript("if (typeof checkForUpdates === 'function') checkForUpdates(false)", null);
    }

    @Override protected void onPause() {
        updates.foreground(false);
        super.onPause();
    }

    @Override protected void onDestroy() {
        updates.close();
        super.onDestroy();
    }

    private class PdfBridge {
        @JavascriptInterface public String appVersion() { return updates.version(); }
        @JavascriptInterface public void checkUpdates(boolean manual, boolean es) {
            runOnUiThread(() -> updates.check(manual, es));
        }

        @JavascriptInterface public void pickContact(boolean withPhone) {
            runOnUiThread(() -> {
                try {
                    // Request one specific number. The picker handles contacts with multiple numbers.
                    Intent pick = new Intent(Intent.ACTION_PICK);
                    if (withPhone) pick.setType(Phone.CONTENT_TYPE);
                    else pick.setData(Contacts.CONTENT_URI);
                    startActivityForResult(pick, withPhone ? PHONE : CONTACT);
                } catch (RuntimeException e) { fail("contact"); }
            });
        }

        @JavascriptInterface public String prepare(String data) {
            String id = UUID.randomUUID().toString();
            File file = QuoteProvider.file(MainActivity.this, id);
            try (OutputStream out = new FileOutputStream(file)) {
                out.write(Base64.decode(data, Base64.DEFAULT));
                return id;
            } catch (Exception e) {
                file.delete();
                return "";
            }
        }

        @JavascriptInterface public void deliver(String id, String name, String mode, String email, String title) {
            runOnUiThread(() -> {
                try {
                    if (!name.matches("[a-zA-Z0-9_-]+[.]pdf") || !QuoteProvider.file(MainActivity.this, id).isFile()) {
                        fail("missing");
                        return;
                    }
                    if ("save".equals(mode)) {
                        savingId = id;
                        startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                            .addCategory(Intent.CATEGORY_OPENABLE).setType(QuoteProvider.MIME)
                            .putExtra(Intent.EXTRA_TITLE, name), EXPORT);
                    } else {
                        share(id, name, mode, email, title);
                    }
                } catch (RuntimeException e) { fail(mode); }
            });
        }
    }

    private void share(String id, String name, String mode, String email, String title) {
        Uri uri = new Uri.Builder().scheme("content").authority(QuoteProvider.AUTHORITY)
            .appendPath(id).appendPath(name).build();
        Intent send = new Intent(Intent.ACTION_SEND).setType(QuoteProvider.MIME)
            .putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        send.setClipData(ClipData.newUri(getContentResolver(), name, uri));
        if ("share".equals(mode)) {
            startActivity(Intent.createChooser(send, title));
            return;
        }

        LinkedHashSet<String> packages = new LinkedHashSet<>();
        if ("whatsapp".equals(mode)) {
            packages.add("com.whatsapp");
            packages.add("com.whatsapp.w4b");
        } else if ("email".equals(mode)) {
            send.putExtra(Intent.EXTRA_SUBJECT, name.substring(0, name.length() - 4));
            if (!email.isEmpty()) send.putExtra(Intent.EXTRA_EMAIL, new String[]{email});
            Intent mail = new Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:"));
            for (ResolveInfo app : getPackageManager().queryIntentActivities(mail, 0)) {
                packages.add(app.activityInfo.packageName);
            }
        }
        ArrayList<Intent> available = new ArrayList<>();
        for (String pkg : packages) {
            Intent intent = new Intent(send).setPackage(pkg);
            if (intent.resolveActivity(getPackageManager()) != null) available.add(intent);
        }
        if (available.isEmpty()) { fail(mode); return; }
        Intent first = available.remove(0);
        if (available.isEmpty()) startActivity(first);
        else startActivity(Intent.createChooser(first, title)
            .putExtra(Intent.EXTRA_INITIAL_INTENTS, available.toArray(new Intent[0])));
    }

    private void importContact(Uri uri, boolean withPhone) {
        if (!"content".equals(uri.getScheme())) { fail("contact"); return; }
        String[] columns = withPhone ? new String[]{Phone.DISPLAY_NAME, Phone.NUMBER}
                                     : new String[]{Contacts.DISPLAY_NAME};
        try (Cursor cursor = getContentResolver().query(uri, columns, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                String name = cursor.getString(0);
                String number = withPhone ? cursor.getString(1) : null;
                if (withPhone && (number == null || number.trim().isEmpty() || cursor.getCount() != 1)) {
                    fail("contact");
                    return;
                }
                if (name != null && !name.trim().isEmpty()) {
                    String phoneArg = withPhone ? JSONObject.quote(number) : "null";
                    web.evaluateJavascript("onContact(" + JSONObject.quote(name) + "," + phoneArg + ")", null);
                    return;
                }
            }
        } catch (RuntimeException ignored) { }
        fail("contact");
    }

    private void report(boolean success) {
        web.evaluateJavascript("onExport(" + success + ")", null);
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (request == AppUpdates.SETTINGS) updates.settingsReturned();
        if ((request == CONTACT || request == PHONE) && uri != null) {
            importContact(uri, request == PHONE);
        }
        if (request == LOGO && picker != null) {
            picker.onReceiveValue(uri != null && "content".equals(uri.getScheme()) ? new Uri[]{uri} : null);
            picker = null;
        }
        if (request == EXPORT) {
            if (uri != null && savingId != null) {
                boolean saved = false;
                try (InputStream in = new FileInputStream(QuoteProvider.file(this, savingId));
                     OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                    byte[] buf = new byte[16384];
                    int count;
                    while ((count = in.read(buf)) != -1) out.write(buf, 0, count);
                    saved = true;
                } catch (Exception e) { saved = false; }
                report(saved);
            }
            savingId = null;
        }
    }

    @Override public void onBackPressed() {
        web.evaluateJavascript("goBack()", value -> {
            if (!"true".equals(value)) moveTaskToBack(true);
        });
    }
}
