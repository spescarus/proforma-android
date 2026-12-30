package es.proforma.local;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.view.WindowInsets;
import android.webkit.*;
import java.io.*;

public class MainActivity extends Activity {
    private WebView web;
    private ValueCallback<Uri[]> picker;
    private static final int EXPORT = 1, LOGO = 2;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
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

    private File pending() { return new File(getCacheDir(), "quote.pdf"); }

    private class PdfBridge {
        @JavascriptInterface public void save(String data, String name) {
            try (OutputStream out = new FileOutputStream(pending())) {
                out.write(Base64.decode(data, Base64.DEFAULT));
            } catch (Exception e) {
                runOnUiThread(() -> report(false));
                return;
            }
            runOnUiThread(() -> startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE).setType("application/pdf")
                .putExtra(Intent.EXTRA_TITLE, name), EXPORT));
        }
    }

    private void report(boolean success) {
        web.evaluateJavascript("onExport(" + success + ")", null);
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (request == LOGO && picker != null) {
            picker.onReceiveValue(uri != null && "content".equals(uri.getScheme()) ? new Uri[]{uri} : null);
            picker = null;
        }
        if (request == EXPORT) {
            if (uri != null) {
                boolean saved = false;
                try (InputStream in = new FileInputStream(pending());
                     OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                    byte[] buf = new byte[16384];
                    int count;
                    while ((count = in.read(buf)) != -1) out.write(buf, 0, count);
                    saved = true;
                } catch (Exception e) { saved = false; }
                report(saved);
            }
            pending().delete();
        }
    }

    @Override public void onBackPressed() {
        web.evaluateJavascript("goBack()", value -> {
            if (!"true".equals(value)) moveTaskToBack(true);
        });
    }
}
