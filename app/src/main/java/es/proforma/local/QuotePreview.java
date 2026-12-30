package es.proforma.local;

import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.pdf.PdfRenderer;
import android.os.ParcelFileDescriptor;
import android.webkit.WebResourceResponse;
import java.io.*;

final class QuotePreview {
    // The WebView invokes this on a resource worker, never the UI thread.
    static WebResourceResponse render(File file, int index) throws IOException {
        try (ParcelFileDescriptor fd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
             PdfRenderer pdf = new PdfRenderer(fd);
             PdfRenderer.Page page = pdf.openPage(index)) {
            int width = 1440;
            int height = width * page.getHeight() / page.getWidth();
            if (height <= 0 || height > 2400) throw new IOException("Unexpected page dimensions");
            Bitmap bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
            try {
                bitmap.eraseColor(Color.WHITE);
                page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                bitmap.compress(Bitmap.CompressFormat.PNG, 100, bytes);
                return new WebResourceResponse("image/png", null, new ByteArrayInputStream(bytes.toByteArray()));
            } finally {
                bitmap.recycle();
            }
        }
    }
}
