package de.devindev.authenticator;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipDescription;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PersistableBundle;
import android.os.SystemClock;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/**
 * DEVinDEV Authenticator fuer Android.
 * Zeigt die Oberflaeche der Chrome-Erweiterung (assets/www) in einem WebView unter
 * https://appassets.androidplatform.net/ an (sicherer Kontext fuer WebCrypto, kein Netz noetig).
 * Jede andere Adresse wird blockiert. Einziges Recht ist die Kamera fuer den QR-Scanner (Abfrage erst beim ersten Scan).
 * Geheimnisse bleiben verschluesselt im privaten WebView-Speicher der App.
 */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://" + HOST + "/www/index.html";
    /** Download-Seite fuer Updates; wird im Browser geoeffnet (die App selbst hat kein Internet). */
    private static final String UPDATE_SEITE = "https://auth.verlegerei.de/share/";
    /** Nach so langer Zeit im Hintergrund wird beim Zurueckkehren gesperrt. */
    private static final long SPERRE_NACH_HINTERGRUND_MS = 60_000;
    /** Kopierter Code wird nach dieser Zeit aus der Zwischenablage entfernt (Codes gelten ohnehin nur 30 s). */
    private static final long ZWISCHENABLAGE_LEEREN_MS = 60_000;
    private static final int WAHL_DATEI = 1;
    private static final int SPEICHERN = 2;
    private static final int KAMERA = 3;
    private static final String CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
            + "img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'";

    private WebView web;
    private long imHintergrundSeit = 0;
    private ValueCallback<Uri[]> dateiRueckruf;
    private String zuSpeichern;
    /** Kamerawunsch der Seite, der auf die Antwort zur Android-Berechtigung wartet. */
    private PermissionRequest kameraAnfrage;
    private final Handler haupt = new Handler(Looper.getMainLooper());

    @Override
    protected void onCreate(Bundle zustand) {
        super.onCreate(zustand);
        // Keine Bildschirmfotos, keine Vorschau im App-Wechsler
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE);
        if (Build.VERSION.SDK_INT >= 33) setRecentsScreenshotEnabled(false);

        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(16, 16, 18));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setGeolocationEnabled(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(false);
        s.setMediaPlaybackRequiresUserGesture(false); // Kamerabild des QR-Scanners (stumm, nur eigene Seiten)
        s.setSafeBrowsingEnabled(false); // kein Netzzugriff vorhanden, nur eigene Inhalte
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        WebView.setWebContentsDebuggingEnabled(false);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return ausliefern(r.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                // Navigation nur innerhalb der eigenen Seiten
                return !HOST.equals(r.getUrl().getHost());
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> rueckruf, FileChooserParams p) {
                if (dateiRueckruf != null) dateiRueckruf.onReceiveValue(null);
                dateiRueckruf = rueckruf;
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/json", "text/plain", "application/octet-stream"});
                try {
                    startActivityForResult(i, WAHL_DATEI);
                } catch (Exception e) {
                    dateiRueckruf = null;
                    return false;
                }
                return true;
            }

            /** QR-Scanner: nur die eigene Seite bekommt nur die Kamera (kein Mikrofon), erst nach Zustimmung in Android. */
            @Override
            public void onPermissionRequest(PermissionRequest anfrage) {
                haupt.post(() -> {
                    Uri herkunft = anfrage.getOrigin();
                    boolean erlaubt = herkunft != null && "https".equals(herkunft.getScheme()) && HOST.equals(herkunft.getHost());
                    for (String r : anfrage.getResources()) {
                        if (!PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) erlaubt = false;
                    }
                    if (!erlaubt) {
                        anfrage.deny();
                        return;
                    }
                    if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                        anfrage.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                        return;
                    }
                    if (kameraAnfrage != null) kameraAnfrage.deny();
                    kameraAnfrage = anfrage;
                    requestPermissions(new String[]{Manifest.permission.CAMERA}, KAMERA);
                });
            }

            @Override
            public void onPermissionRequestCanceled(PermissionRequest anfrage) {
                haupt.post(() -> {
                    if (anfrage == kameraAnfrage) kameraAnfrage = null;
                });
            }
        });
        web.addJavascriptInterface(new Bruecke(), "DEVinDEVAndroid");

        // Randlos ab Android 15: Inhalt nicht unter Status- und Navigationsleiste legen
        web.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime() | WindowInsets.Type.displayCutout());
                view.setPadding(i.left, i.top, i.right, i.bottom);
            } else {
                view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(), insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            }
            return insets;
        });
        setContentView(web);
        web.loadUrl(START);
    }

    /** Dateien nur aus assets/ liefern; alles andere (auch Netzadressen) bekommt 404. */
    private WebResourceResponse ausliefern(Uri url) {
        Map<String, String> kopf = new HashMap<>();
        kopf.put("Content-Security-Policy", CSP);
        kopf.put("Cache-Control", "no-store");
        kopf.put("X-Content-Type-Options", "nosniff");
        String pfad = url.getPath();
        if (!"https".equals(url.getScheme()) || !HOST.equals(url.getHost()) || pfad == null || !pfad.startsWith("/www/") || pfad.contains("..")) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", kopf, new ByteArrayInputStream(new byte[0]));
        }
        try {
            InputStream ein = getAssets().open(pfad.substring(1));
            return new WebResourceResponse(mime(pfad), mime(pfad).startsWith("text/") ? "utf-8" : null, 200, "OK", kopf, ein);
        } catch (Exception e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", kopf, new ByteArrayInputStream(new byte[0]));
        }
    }

    private static String mime(String pfad) {
        String p = pfad.toLowerCase();
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".ico")) return "image/x-icon";
        if (p.endsWith(".svg")) return "image/svg+xml";
        return "application/octet-stream";
    }

    @Override
    protected void onStop() {
        super.onStop();
        imHintergrundSeit = SystemClock.elapsedRealtime();
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (web == null) return;
        boolean lange = imHintergrundSeit > 0 && SystemClock.elapsedRealtime() - imHintergrundSeit > SPERRE_NACH_HINTERGRUND_MS;
        imHintergrundSeit = 0;
        // Ueberfaellige Sperr-Alarme pruefen (Zeitgeber laufen im Hintergrund nicht zuverlaessig)
        web.evaluateJavascript(lange ? "window.__androidSperren && window.__androidSperren()" : "window.__androidWieder && window.__androidWieder()", null);
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    @Override
    @SuppressWarnings("deprecation")
    protected void onActivityResult(int anfrage, int ergebnis, Intent daten) {
        super.onActivityResult(anfrage, ergebnis, daten);
        if (anfrage == WAHL_DATEI) {
            Uri u = (ergebnis == RESULT_OK && daten != null) ? daten.getData() : null;
            if (dateiRueckruf != null) dateiRueckruf.onReceiveValue(u == null ? null : new Uri[]{u});
            dateiRueckruf = null;
        } else if (anfrage == SPEICHERN) {
            String text = zuSpeichern;
            zuSpeichern = null;
            if (ergebnis != RESULT_OK || daten == null || daten.getData() == null || text == null) {
                meldung("Speichern abgebrochen.", false);
                return;
            }
            try (OutputStream aus = getContentResolver().openOutputStream(daten.getData(), "wt")) {
                aus.write(text.getBytes(StandardCharsets.UTF_8));
                meldung("Sicherung gespeichert (verschlüsselt).", true);
            } catch (Exception e) {
                meldung("Speichern fehlgeschlagen.", false);
            }
        }
    }

    @Override
    public void onRequestPermissionsResult(int anfrage, String[] rechte, int[] ergebnisse) {
        super.onRequestPermissionsResult(anfrage, rechte, ergebnisse);
        if (anfrage != KAMERA) return;
        PermissionRequest a = kameraAnfrage;
        kameraAnfrage = null;
        if (a == null) return;
        if (ergebnisse.length > 0 && ergebnisse[0] == PackageManager.PERMISSION_GRANTED) {
            a.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        } else {
            a.deny();
        }
    }

    private void meldung(String text, boolean ok) {
        if (web == null) return;
        String js = "window.__meldung && window.__meldung(" + jsText(text) + "," + (ok ? "'ok'" : "'fehler'") + ")";
        web.evaluateJavascript(js, null);
    }

    private static String jsText(String s) {
        StringBuilder b = new StringBuilder("\"");
        for (char c : s.toCharArray()) {
            if (c == '"' || c == '\\') b.append('\\').append(c);
            else if (c < 0x20 || c > 0x7e) b.append(String.format("\\u%04x", (int) c));
            else b.append(c);
        }
        return b.append('"').toString();
    }

    /** Schnittstelle fuer bruecke.js. Nur die eigene Seite ist geladen (Navigation nach aussen ist gesperrt). */
    private class Bruecke {
        @JavascriptInterface
        public void kopieren(String text) {
            if (text == null || text.length() > 64) return;
            haupt.post(() -> {
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                ClipData cd = ClipData.newPlainText("Code", text);
                // Android 13+: als vertraulich markieren, damit die Vorschau den Code nicht zeigt
                PersistableBundle extra = new PersistableBundle();
                extra.putBoolean(Build.VERSION.SDK_INT >= 33 ? ClipDescription.EXTRA_IS_SENSITIVE : "android.content.extra.IS_SENSITIVE", true);
                cd.getDescription().setExtras(extra);
                cm.setPrimaryClip(cd);
                haupt.postDelayed(() -> {
                    try {
                        ClipData jetzt = cm.getPrimaryClip();
                        if (jetzt != null && jetzt.getItemCount() > 0 && text.contentEquals(jetzt.getItemAt(0).coerceToText(MainActivity.this)) && Build.VERSION.SDK_INT >= 28) {
                            cm.clearPrimaryClip();
                        }
                    } catch (Exception ignoriert) {
                        // ohne Fokus darf die App die Zwischenablage ggf. nicht lesen; dann bleibt sie stehen
                    }
                }, ZWISCHENABLAGE_LEEREN_MS);
            });
        }

        @JavascriptInterface
        public void speichern(String name, String text) {
            if (text == null || text.length() > 5_000_000) return;
            String dateiname = (name == null || !name.matches("[A-Za-z0-9._-]{1,80}")) ? "devindev-authenticator.json" : name;
            haupt.post(() -> {
                zuSpeichern = text;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("application/json");
                i.putExtra(Intent.EXTRA_TITLE, dateiname);
                try {
                    startActivityForResult(i, SPEICHERN);
                } catch (Exception e) {
                    zuSpeichern = null;
                    meldung("Kein Speicherort verfügbar.", false);
                }
            });
        }

        @JavascriptInterface
        public String version() {
            try {
                String v = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
                return v != null && v.matches("[0-9]{1,3}[.][0-9]{1,3}[.][0-9]{1,3}") ? v : "";
            } catch (Exception e) {
                return "";
            }
        }

        /** Oeffnet die Download-Seite im Browser; Adresse fest, nur die eigene Versionsnummer wird angehaengt. */
        @JavascriptInterface
        public void updateSeite() {
            String v = version();
            haupt.post(() -> {
                Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(UPDATE_SEITE + (v.isEmpty() ? "" : "?android=" + v) + "#android"));
                i.addCategory(Intent.CATEGORY_BROWSABLE);
                try {
                    startActivity(i);
                } catch (Exception e) {
                    meldung("Kein Browser gefunden. Adresse: auth.verlegerei.de/share", false);
                }
            });
        }
    }
}
