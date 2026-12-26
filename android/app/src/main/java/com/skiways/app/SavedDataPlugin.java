package com.skiways.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.util.AtomicFile;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "SkiWaysSavedData")
public class SavedDataPlugin extends Plugin {
    private static final int MAX_FILE_BYTES = 2 * 1024 * 1024;

    private AtomicFile store() {
        return new AtomicFile(new File(getContext().getNoBackupFilesDir(), "skiways-saved-data.json"));
    }

    @PluginMethod
    public void read(PluginCall call) {
        try {
            String json = new String(store().readFully(), StandardCharsets.UTF_8);
            call.resolve(new JSObject().put("json", json));
        } catch (FileNotFoundException missing) {
            if (store().getBaseFile().exists()) call.reject("Could not open private app data", missing);
            else call.resolve(new JSObject());
        } catch (IOException error) {
            call.reject("Could not read private app data", error);
        }
    }

    @PluginMethod
    public void write(PluginCall call) {
        String json = call.getString("json");
        if (json == null) {
            call.reject("Missing saved data");
            return;
        }
        AtomicFile file = store();
        FileOutputStream out = null;
        try {
            out = file.startWrite();
            out.write(json.getBytes(StandardCharsets.UTF_8));
            file.finishWrite(out);
            call.resolve();
        } catch (IOException error) {
            if (out != null) file.failWrite(out);
            call.reject("Could not save private app data", error);
        }
    }

    @PluginMethod
    public void exportFile(PluginCall call) {
        String json = call.getString("json");
        String filename = call.getString("filename");
        if (json == null || json.getBytes(StandardCharsets.UTF_8).length > MAX_FILE_BYTES
                || filename == null || !filename.matches("skiways-backup-[0-9]{4}-[0-9]{2}-[0-9]{2}\\.json")) {
            call.reject("Invalid SkiWays backup");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/json");
        intent.putExtra(Intent.EXTRA_TITLE, filename);
        try {
            startActivityForResult(call, intent, "saveExport");
        } catch (RuntimeException error) {
            call.reject("Could not open the document picker", error);
        }
    }

    @ActivityCallback
    private void saveExport(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK) {
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        Uri uri = result.getData() == null ? null : result.getData().getData();
        if (uri == null || !"content".equals(uri.getScheme())) {
            call.reject("The picker did not provide a document");
            return;
        }
        try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")) {
            if (out == null) throw new IOException("The selected document could not be opened");
            String json = call.getString("json");
            if (json == null) throw new IOException("The export data is no longer available");
            out.write(json.getBytes(StandardCharsets.UTF_8));
        } catch (IOException | SecurityException error) {
            call.reject("Could not write the backup file", error);
            return;
        }
        call.resolve(new JSObject().put("saved", true));
    }

    @PluginMethod
    public void importFile(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*");
        try {
            startActivityForResult(call, intent, "openImport");
        } catch (RuntimeException error) {
            call.reject("Could not open the document picker", error);
        }
    }

    @ActivityCallback
    private void openImport(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK) {
            call.resolve(new JSObject());
            return;
        }
        Uri uri = result.getData() == null ? null : result.getData().getData();
        if (uri == null || !"content".equals(uri.getScheme())) {
            call.reject("The picker did not provide a document");
            return;
        }
        try (InputStream input = getContext().getContentResolver().openInputStream(uri)) {
            if (input == null) throw new IOException("The selected document could not be opened");
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            int read;
            while ((read = input.read(buffer)) != -1) {
                if (bytes.size() + read > MAX_FILE_BYTES) throw new IOException("Backup is too large");
                bytes.write(buffer, 0, read);
            }
            call.resolve(new JSObject().put("json", new String(bytes.toByteArray(), StandardCharsets.UTF_8)));
        } catch (IOException | SecurityException error) {
            call.reject("Could not read the backup file", error);
        }
    }
}
