package com.koibunny.cozycatpuzzle;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.FrameLayout;
import android.widget.Toast;
import androidx.webkit.WebViewAssetLoader;
import java.io.ByteArrayInputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final int EXPORT_REQUEST = 42;
    private WebView webView;
    private String pendingExport;
    private volatile Uri lastExportUri;
    private boolean foreground;
    private final Object clockLock=new Object();
    private long foregroundTotal,foregroundSince;

    private void setForeground(boolean active) {
        synchronized(clockLock) {
            long now=android.os.SystemClock.elapsedRealtime();
            if(foreground)foregroundTotal+=now-foregroundSince;
            foreground=active;foregroundSince=now;
        }
    }
    public long getForegroundMillis() {
        synchronized(clockLock) {return foregroundTotal+(foreground?android.os.SystemClock.elapsedRealtime()-foregroundSince:0);}
    }
    public boolean isGameForeground() {synchronized(clockLock){return foreground;}}

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(255,247,232));
        root.setOnApplyWindowInsetsListener((view,insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                view.setPadding(bars.left,bars.top,bars.right,bars.bottom);
            } else view.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());
            return insets;
        });
        webView = new WebView(this);
        webView.setBackgroundColor(Color.rgb(255,247,232));
        root.addView(webView,new FrameLayout.LayoutParams(-1,-1));
        setContentView(root);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setBlockNetworkLoads(true);
        settings.setMediaPlaybackRequiresUserGesture(true);
        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
            .addPathHandler("/",new WebViewAssetLoader.AssetsPathHandler(this)).build();
        webView.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest request) {
                Uri url=request.getUrl();
                if ("https".equals(url.getScheme()) && HOST.equals(url.getHost())) {
                    WebResourceResponse response=loader.shouldInterceptRequest(url);
                    if (response!=null) {
                        if (url.getPath()!=null && url.getPath().endsWith(".mjs")) response.setMimeType("text/javascript");
                        return response;
                    }
                }
                return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",null,new ByteArrayInputStream(new byte[0]));
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request) {
                return !HOST.equals(request.getUrl().getHost());
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(ConsoleMessage message) {
                Log.i("CozyCatWeb",message.message());return true;
            }
        });
        webView.addJavascriptInterface(new ExportBridge(),"CatPuzzleAndroid");
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,this::handleBack);
        String query=BuildConfig.DEBUG && getIntent().getBooleanExtra("smoke_test",false)?"?test=1":"";
        webView.loadUrl("https://"+HOST+"/index.html"+query);
    }

    private void handleBack() {
        webView.evaluateJavascript("window.catPuzzleNativeBack ? window.catPuzzleNativeBack() : false",value -> {
            if (!"true".equals(value)) new AlertDialog.Builder(this).setTitle("结束这次午睡安排？")
                .setMessage("进度已经自动保存，下次可以接着玩。")
                .setNegativeButton("继续安排",null).setPositiveButton("保存并退出",(d,w)->finish()).show();
        });
    }
    @Override public void onBackPressed() { handleBack(); }
    @Override protected void onPause() {
        setForeground(false);
        if (webView!=null) webView.evaluateJavascript("window.catPuzzleLifecycle && window.catPuzzleLifecycle(false)",value->{if(!foreground)webView.onPause();});
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        setForeground(true);
        if (webView!=null) {webView.onResume();webView.evaluateJavascript("window.catPuzzleLifecycle && window.catPuzzleLifecycle(true)",null);}
    }
    @Override protected void onDestroy() {
        if (webView!=null) {webView.removeJavascriptInterface("CatPuzzleAndroid");webView.destroy();}
        super.onDestroy();
    }
    public WebView getGameWebView() { return webView; }
    public Uri getLastExportUri() { return lastExportUri; }
    public class ExportBridge {
        @JavascriptInterface public long foregroundMillis() {return getForegroundMillis();}
        @JavascriptInterface public void exportRecords(String json) {
            if (json==null || json.length()>1_000_000) return;
            try {new org.json.JSONObject(json);} catch (org.json.JSONException error) {return;}
            runOnUiThread(()->{
                pendingExport=json;lastExportUri=null;
                Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/json")
                    .addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_TITLE,"猫咪挤一挤-试玩记录.json");
                startActivityForResult(intent,EXPORT_REQUEST);
            });
        }
    }
    @Override protected void onActivityResult(int request,int result,Intent data) {
        super.onActivityResult(request,result,data);
        if (request==EXPORT_REQUEST) {
            String text=pendingExport;pendingExport=null;
            if (result==RESULT_OK && data!=null && data.getData()!=null && text!=null) {
                try {
                    try (OutputStream out=getContentResolver().openOutputStream(data.getData())) {
                        if (out==null) throw new java.io.IOException("Cannot open document");
                        out.write(text.getBytes(StandardCharsets.UTF_8));out.flush();
                    }
                    lastExportUri=data.getData();Toast.makeText(this,"试玩记录已导出",Toast.LENGTH_SHORT).show();
                } catch (Exception error) {Toast.makeText(this,"导出未完成，请重试",Toast.LENGTH_SHORT).show();}
            }
        }
    }
}
