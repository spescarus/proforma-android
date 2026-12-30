package es.proforma.local;

import java.io.*;

public class UpdateFeedTest {
    private static void check(boolean ok) {
        if (!ok) throw new AssertionError();
    }

    public static void main(String[] args) throws Exception {
        String commit = "c7b9b947213f320e6e27ae5c9a4376ee22e9e1e0";
        String hash = "b0313b1f2a7860681065c0e81bf4997d1ef75a7360de9852c93c622ac9975db1";
        UpdateFeed release = new UpdateFeed(3, "1.2", commit, hash);
        check(release.newerThan(2));
        check(!release.newerThan(3) && !release.newerThan(4));
        check(release.path().equals(commit + "/Proforma-1.2.apk"));
        for (String invalid : new String[]{"../", "v2", "1.3?", "1.0/evil"}) {
            try {
                new UpdateFeed(3, invalid, commit, hash);
                throw new AssertionError();
            } catch (IOException expected) { }
        }
        try {
            new UpdateFeed(3, "1.2", "main", hash);
            throw new AssertionError();
        } catch (IOException expected) { }
        try {
            UpdateFeed.copy(new ByteArrayInputStream(new byte[101]), new ByteArrayOutputStream(), 100);
            throw new AssertionError();
        } catch (IOException expected) { }
        String digest = UpdateFeed.copy(new ByteArrayInputStream(new byte[0]), new ByteArrayOutputStream(), 100);
        check(digest.equals("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"));
        if (args.length == 1) {
            // Optional integration check with a local copy of the signed v1.2 APK.
            try (InputStream apk = new FileInputStream(args[0])) {
                check(UpdateFeed.copy(apk, new ByteArrayOutputStream(), 32 * 1024 * 1024).equals(hash));
            }
        }
        System.out.println("Update feed checks passed");
    }
}
