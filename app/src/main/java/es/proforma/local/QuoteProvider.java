package es.proforma.local;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;
import java.util.List;

/** Only a receiving app with a temporary grant can read the selected PDF. */
public final class QuoteProvider extends ContentProvider {
    static final String AUTHORITY = "es.proforma.local.quotes";
    static final String MIME = "application/pdf";

    static File file(Context context, String id) {
        if (id == null || !id.matches("[0-9a-f-]{36}")) throw new IllegalArgumentException();
        return new File(context.getCacheDir(), "quote-" + id + ".pdf");
    }

    static void clean(Context context) {
        File[] files = context.getCacheDir().listFiles();
        if (files == null) return;
        long cutoff = System.currentTimeMillis() - 86400000L;
        for (File f : files) {
            if (f.getName().matches("quote-[0-9a-f-]{36}[.]pdf") && f.lastModified() < cutoff) {
                f.delete();
            }
        }
    }

    @Override public boolean onCreate() { return true; }
    @Override public String getType(Uri uri) { return MIME; }

    private File resolve(Uri uri) {
        List<String> parts = uri.getPathSegments();
        if (parts.size() != 2 || !AUTHORITY.equals(uri.getAuthority())) throw new IllegalArgumentException();
        return file(getContext(), parts.get(0));
    }

    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if (!"r".equals(mode)) throw new FileNotFoundException("Read only");
        return ParcelFileDescriptor.open(resolve(uri), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override public Cursor query(Uri uri, String[] columns, String selection, String[] args, String order) {
        File pdf = resolve(uri);
        if (columns == null) columns = new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor result = new MatrixCursor(columns);
        if (pdf.isFile()) {
            MatrixCursor.RowBuilder row = result.newRow();
            for (String column : columns) {
                if (OpenableColumns.DISPLAY_NAME.equals(column)) row.add(uri.getLastPathSegment());
                else if (OpenableColumns.SIZE.equals(column)) row.add(pdf.length());
                else row.add(null);
            }
        }
        return result;
    }

    @Override public Uri insert(Uri uri, ContentValues values) { throw new UnsupportedOperationException(); }
    @Override public int update(Uri uri, ContentValues values, String s, String[] a) { throw new UnsupportedOperationException(); }
    @Override public int delete(Uri uri, String s, String[] a) { throw new UnsupportedOperationException(); }
}
