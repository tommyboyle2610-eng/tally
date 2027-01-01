package app.tally.habits;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.Iterator;
import org.json.JSONException;
import org.json.JSONObject;

/** What the widget shows, plus ticks made on it that Tally has not saved yet. */
final class WidgetStore {

    private WidgetStore() {}

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("widget", Context.MODE_PRIVATE);
    }

    private static JSONObject read(Context context, String key) {
        try {
            return new JSONObject(prefs(context).getString(key, "{}"));
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    static JSONObject data(Context context) {
        return read(context, "data");
    }

    static JSONObject ticks(Context context) {
        return read(context, "ticks");
    }

    static synchronized void tick(Context context, String key, boolean on) {
        JSONObject ticks = ticks(context);
        try {
            ticks.put(key, new JSONObject().put("on", on).put("at", System.currentTimeMillis()));
        } catch (JSONException e) {
            return;
        }
        // commit, not apply: Android may end the process as soon as the receiver returns.
        prefs(context).edit().putString("ticks", ticks.toString()).commit();
    }

    /** Null data means signed out, which clears everything. Ticks newer than the ones Tally saw are kept. */
    static synchronized void save(Context context, String data, JSONObject seen) {
        if (data == null) {
            prefs(context).edit().clear().commit();
            return;
        }
        JSONObject ticks = ticks(context);
        for (Iterator<String> keys = seen.keys(); keys.hasNext();) {
            String key = keys.next();
            JSONObject now = ticks.optJSONObject(key);
            JSONObject then = seen.optJSONObject(key);
            if (now != null && then != null && now.optLong("at") == then.optLong("at")) ticks.remove(key);
        }
        prefs(context).edit().putString("data", data).putString("ticks", ticks.toString()).commit();
    }
}
