package app.tally.habits;

import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.net.Uri;
import android.provider.Settings;
import android.util.Base64;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** The app icon, the reminder sound's Android settings, and installing updates. */
@CapacitorPlugin(name = "Phone")
public class PhonePlugin extends Plugin {

    /** Updates come from here and nowhere else. Android also refuses one signed with a different key. */
    private static final String RELEASES = "https://github.com/tommyboyle2610-eng/tally/releases/download/";

    private static final String[] IDS = { "original", "buddy", "bloc", "comic", "blank" };
    private static final String[] ALIASES = { "MainActivity", "IconBuddy", "IconBloc", "IconComic", "IconBlank" };
    private static final int[] ICONS = { R.mipmap.ic_launcher, R.mipmap.ic_buddy, R.mipmap.ic_bloc, R.mipmap.ic_comic, R.mipmap.ic_blank };

    private int chosen = -1;

    private ComponentName alias(int i) {
        return new ComponentName(getContext(), "app.tally.habits." + ALIASES[i]);
    }

    private int current() {
        PackageManager manager = getContext().getPackageManager();
        for (int i = 1; i < ALIASES.length; i++)
            if (manager.getComponentEnabledSetting(alias(i)) == PackageManager.COMPONENT_ENABLED_STATE_ENABLED) return i;
        return 0;
    }

    @PluginMethod
    public void icons(PluginCall call) {
        JSArray list = new JSArray();
        for (int i = 0; i < IDS.length; i++) {
            Bitmap bitmap = Bitmap.createBitmap(192, 192, Bitmap.Config.ARGB_8888);
            Drawable icon = ContextCompat.getDrawable(getContext(), ICONS[i]);
            icon.setBounds(0, 0, 192, 192);
            icon.draw(new Canvas(bitmap));
            ByteArrayOutputStream png = new ByteArrayOutputStream();
            bitmap.compress(Bitmap.CompressFormat.PNG, 100, png);
            list.put(new JSObject().put("id", IDS[i]).put("image", "data:image/png;base64," + Base64.encodeToString(png.toByteArray(), Base64.NO_WRAP)));
        }
        call.resolve(new JSObject().put("icons", list).put("current", IDS[chosen < 0 ? current() : chosen]));
    }

    @PluginMethod
    public void setIcon(PluginCall call) {
        for (int i = 0; i < IDS.length; i++) {
            if (!IDS[i].equals(call.getString("id"))) continue;
            chosen = i;
            call.resolve();
            return;
        }
        call.reject("Unknown icon");
    }

    /** Android may close an app whose icon changes, so the change waits until Tally is out of sight. */
    @Override
    protected void handleOnStop() {
        if (chosen < 0 || chosen == current()) return;
        PackageManager manager = getContext().getPackageManager();
        // The new one goes first, so Tally is never without an icon.
        manager.setComponentEnabledSetting(alias(chosen), PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP);
        for (int i = 0; i < ALIASES.length; i++)
            if (i != chosen) manager.setComponentEnabledSetting(alias(i), PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
    }

    @PluginMethod
    public void soundSettings(PluginCall call) {
        getActivity().startActivity(new Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS)
            .putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName())
            .putExtra(Settings.EXTRA_CHANNEL_ID, call.getString("channel")));
        call.resolve();
    }

    /** Downloads the update unless it is already here, then opens Android's own install screen. */
    @PluginMethod
    public void install(PluginCall call) {
        String url = call.getString("url", "");
        if (!url.startsWith(RELEASES) || url.contains("..")) {
            call.reject("Not a Tally release");
            return;
        }
        new Thread(() -> {
            try {
                File dir = new File(getContext().getCacheDir(), "updates");
                File apk = new File(dir, Integer.toHexString(url.hashCode()) + ".apk");
                if (!apk.exists()) download(url, dir, apk);
                Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", apk);
                getActivity().startActivity(new Intent(Intent.ACTION_VIEW)
                    .setDataAndType(uri, "application/vnd.android.package-archive")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
                call.resolve();
            } catch (Exception e) {
                call.reject("The update could not be installed", e);
            }
        }).start();
    }

    private void download(String url, File dir, File apk) throws IOException {
        File[] old = dir.listFiles();
        if (old != null) for (File f : old) f.delete();
        dir.mkdirs();
        File part = new File(dir, "part");
        HttpURLConnection web = (HttpURLConnection) new URL(url).openConnection();
        web.setConnectTimeout(15000);
        web.setReadTimeout(30000);
        try {
            if (web.getResponseCode() != 200) throw new IOException("HTTP " + web.getResponseCode());
            long size = web.getContentLengthLong();
            long done = 0;
            int shown = -1;
            try (InputStream in = web.getInputStream(); OutputStream out = new FileOutputStream(part)) {
                byte[] buffer = new byte[65536];
                for (int n; (n = in.read(buffer)) > 0; ) {
                    out.write(buffer, 0, n);
                    done += n;
                    int percent = size > 0 ? (int) (done * 100 / size) : 0;
                    if (percent != shown) notifyListeners("progress", new JSObject().put("percent", shown = percent));
                }
            }
            if (size > 0 && done != size) throw new IOException("The download was cut short");
            if (!part.renameTo(apk)) throw new IOException("The download could not be saved");
        } finally {
            web.disconnect();
        }
    }
}
