package app.tally.habits;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Passes Tally's data to the home screen widget, and ticks made there back to Tally. */
@CapacitorPlugin(name = "Widget")
public class WidgetPlugin extends Plugin {

    private static WidgetPlugin live;

    @Override
    public void load() {
        live = this;
        opened(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        opened(intent);
    }

    @Override
    protected void handleOnDestroy() {
        if (live == this) live = null;
    }

    private void opened(Intent intent) {
        boolean replayed = (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
        if (TallyWidget.ADD.equals(intent.getAction()) && !replayed) notifyListeners("add", new JSObject(), true);
    }

    /** Lets a running Tally save the tick right away. Otherwise it is picked up the next time Tally opens. */
    static void ticked() {
        if (live != null) live.notifyListeners("ticked", new JSObject());
    }

    @PluginMethod
    public void ticks(PluginCall call) {
        call.resolve(new JSObject().put("ticks", WidgetStore.ticks(getContext())));
    }

    @PluginMethod
    public void update(PluginCall call) {
        WidgetStore.save(getContext(), call.getString("data"), call.getObject("seen", new JSObject()));
        TallyWidget.draw(getContext());
        call.resolve();
    }

    @PluginMethod
    public void pin(PluginCall call) {
        AppWidgetManager manager = AppWidgetManager.getInstance(getContext());
        boolean asked = manager.isRequestPinAppWidgetSupported()
            && manager.requestPinAppWidget(new ComponentName(getContext(), TallyWidget.class), null, null);
        call.resolve(new JSObject().put("asked", asked));
    }
}
