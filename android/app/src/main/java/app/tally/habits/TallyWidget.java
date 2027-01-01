package app.tally.habits;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Paint;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** Today's habits and tasks on the home screen. Draws what Tally last saved, with newer ticks on top. */
public class TallyWidget extends AppWidgetProvider {

    static final String ADD = "app.tally.habits.ADD";
    private static final String TICK = "app.tally.habits.TICK";
    private static final String NEW_DAY = "app.tally.habits.NEW_DAY";
    private static final int FLAGS = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
    /** Heights in dp, matching widget.xml and widget_row.xml. */
    private static final int HEADER = 76;
    private static final int ROW = 48;

    private record Item(String key, String name, String note, boolean done) {}

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (TICK.equals(intent.getAction())) {
            WidgetStore.tick(context, intent.getStringExtra("key"), intent.getBooleanExtra("on", true));
            draw(context);
            WidgetPlugin.ticked();
        } else if (NEW_DAY.equals(intent.getAction())) draw(context);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        draw(context);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        draw(context);
    }

    static void draw(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, TallyWidget.class));
        if (ids.length == 0) return;
        JSONObject data = WidgetStore.data(context);
        JSONObject day = today(data.optJSONArray("days"));
        for (int id : ids) {
            Bundle size = manager.getAppWidgetOptions(id);
            // Android reports the tall size for portrait and the short one for landscape.
            manager.updateAppWidget(id, new RemoteViews(
                build(context, data, day, size.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT)),
                build(context, data, day, size.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT))
            ));
        }
        if (day != null) {
            PendingIntent next = PendingIntent.getBroadcast(context, 0, new Intent(context, TallyWidget.class).setAction(NEW_DAY), FLAGS);
            context.getSystemService(AlarmManager.class).set(AlarmManager.RTC, day.optLong("until") + 1000, next);
        }
    }

    private static JSONObject today(JSONArray days) {
        long now = System.currentTimeMillis();
        for (int i = 0; days != null && i < days.length(); i++) {
            JSONObject day = days.optJSONObject(i);
            if (now < day.optLong("until")) return day;
        }
        return null;
    }

    /** The day's rows, with ticks Tally has not saved yet already applied. */
    private static List<Item> items(Context context, JSONObject day) {
        JSONObject ticks = WidgetStore.ticks(context);
        JSONArray all = day.optJSONArray("items");
        List<Item> out = new ArrayList<>();
        for (int i = 0; all != null && i < all.length(); i++) {
            JSONObject o = all.optJSONObject(i);
            String key = o.isNull("key") ? null : o.optString("key");
            JSONObject tick = key == null ? null : ticks.optJSONObject(key);
            boolean done = tick == null ? o.optBoolean("done") : tick.optBoolean("on");
            // A task ticked on an earlier day is finished, even though Tally has not opened since.
            if (tick != null && done && tick.optLong("at") < day.optLong("from")) continue;
            out.add(new Item(key, o.optString("name"), o.optString("note"), done));
        }
        return out;
    }

    private static RemoteViews build(Context context, JSONObject data, JSONObject day, int height) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget);
        Paints paints = new Paints(context, data.optJSONObject("look"));
        paints.image(views, R.id.widget_bg, "bg");
        paints.text(views, R.id.widget_title, "text");
        paints.text(views, R.id.widget_status, "muted");
        paints.text(views, R.id.widget_empty, "text");
        paints.text(views, R.id.widget_more, "muted");
        paints.image(views, R.id.widget_add_bg, "accent");
        paints.image(views, R.id.widget_add_plus, "ink");
        views.setImageViewResource(R.id.widget_add_bg, paints.square ? R.drawable.widget_square : R.drawable.widget_circle);

        Intent open = new Intent(context, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent launch = PendingIntent.getActivity(context, 0, open, FLAGS);
        views.setOnClickPendingIntent(R.id.widget_root, launch);
        views.setOnClickPendingIntent(R.id.widget_add, PendingIntent.getActivity(context, 0, new Intent(context, MainActivity.class).setAction(ADD).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), FLAGS));

        views.removeAllViews(R.id.widget_rows);
        if (day == null) {
            views.setTextViewText(R.id.widget_title, context.getString(R.string.app_name));
            views.setViewVisibility(R.id.widget_status, View.GONE);
            views.setViewVisibility(R.id.widget_add, View.GONE);
            views.setViewVisibility(R.id.widget_more, View.GONE);
            views.setTextViewText(R.id.widget_empty, context.getString(R.string.widget_open));
            views.setViewVisibility(R.id.widget_empty, View.VISIBLE);
            return views;
        }

        List<Item> items = items(context, day);
        long finished = items.stream().filter(Item::done).count();
        views.setTextViewText(R.id.widget_title, day.optString("title"));
        views.setViewVisibility(R.id.widget_status, items.isEmpty() ? View.GONE : View.VISIBLE);
        views.setTextViewText(R.id.widget_status, context.getString(R.string.widget_status, finished, items.size()));
        views.setViewVisibility(R.id.widget_add, View.VISIBLE);
        views.setViewVisibility(R.id.widget_empty, items.isEmpty() ? View.VISIBLE : View.GONE);
        views.setTextViewText(R.id.widget_empty, context.getString(R.string.widget_nothing));

        int room = Math.max(1, ((height > 0 ? height : 220) - HEADER) / ROW);
        boolean fits = items.size() <= room;
        // When not everything fits, what is still to do comes first.
        if (!fits) items.sort((a, b) -> Boolean.compare(a.done, b.done));
        int shown = fits ? items.size() : Math.max(1, room - 1);
        for (Item item : items.subList(0, shown)) views.addView(R.id.widget_rows, row(context, item, paints, launch));
        views.setViewVisibility(R.id.widget_more, fits ? View.GONE : View.VISIBLE);
        views.setTextViewText(R.id.widget_more, context.getString(R.string.widget_more, items.size() - shown));
        return views;
    }

    private static RemoteViews row(Context context, Item item, Paints paints, PendingIntent launch) {
        RemoteViews row = new RemoteViews(context.getPackageName(), R.layout.widget_row);
        row.setTextViewText(R.id.row_name, item.name);
        row.setInt(R.id.row_name, "setPaintFlags", Paint.ANTI_ALIAS_FLAG | (item.done ? Paint.STRIKE_THRU_TEXT_FLAG : 0));
        row.setTextViewText(R.id.row_note, item.note);
        row.setViewVisibility(R.id.row_note, item.note.isEmpty() ? View.GONE : View.VISIBLE);
        paints.text(row, R.id.row_name, item.done ? "muted" : "text");
        paints.text(row, R.id.row_note, "muted");
        row.setImageViewResource(R.id.row_mark, item.done
            ? (paints.square ? R.drawable.widget_square : R.drawable.widget_circle)
            : (paints.square ? R.drawable.widget_square_open : R.drawable.widget_circle_open));
        paints.image(row, R.id.row_mark, "accent");
        row.setViewVisibility(R.id.row_tick, item.done ? View.VISIBLE : View.GONE);
        paints.image(row, R.id.row_tick, "ink");
        int says = item.key == null ? R.string.widget_row_open : item.done ? R.string.widget_row_done : R.string.widget_row_todo;
        row.setContentDescription(R.id.row, context.getString(says, item.name, item.note));
        if (item.key == null) {
            row.setOnClickPendingIntent(R.id.row, launch);
        } else {
            Intent tick = new Intent(context, TallyWidget.class).setAction(TICK).setData(Uri.fromParts("tally", item.key, null))
                .putExtra("key", item.key).putExtra("on", !item.done);
            row.setOnClickPendingIntent(R.id.row, PendingIntent.getBroadcast(context, 0, tick, FLAGS));
        }
        return row;
    }

    /** Applies the chosen theme's colors. "Match phone" follows dark mode by itself from Android 12 on. */
    private static final class Paints {

        final boolean square;
        private final JSONObject light;
        private final JSONObject dark;
        private final boolean night;

        Paints(Context context, JSONObject look) {
            square = look != null && look.optBoolean("square");
            light = look == null ? null : look.optJSONObject("light");
            dark = look == null ? null : look.optJSONObject("dark");
            night = (context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        }

        void image(RemoteViews views, int id, String color) {
            set(views, id, "setColorFilter", color);
        }

        void text(RemoteViews views, int id, String color) {
            set(views, id, "setTextColor", color);
        }

        private void set(RemoteViews views, int id, String method, String color) {
            int day = parse(light, color);
            int dusk = parse(dark, color);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) views.setColorInt(id, method, day, dusk);
            else views.setInt(id, method, night ? dusk : day);
        }

        private static int parse(JSONObject colors, String name) {
            try {
                return Color.parseColor(colors.optString(name));
            } catch (RuntimeException e) {
                // Nothing saved yet: the default theme's colors.
                return switch (name) {
                    case "bg", "ink" -> 0xFF1C2350;
                    case "muted" -> 0xFFBCC3EE;
                    case "accent" -> 0xFFFF8F7E;
                    default -> 0xFFF3F4FF;
                };
            }
        }
    }
}
