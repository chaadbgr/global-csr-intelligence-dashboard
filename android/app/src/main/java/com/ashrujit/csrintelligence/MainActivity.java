package com.ashrujit.csrintelligence;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.*;
import android.content.*;
import android.net.Uri;
import android.app.DownloadManager;
import android.os.Environment;
import android.view.*;
import android.widget.*;
import android.graphics.Bitmap;

public class MainActivity extends Activity {
  private WebView webView;
  private ValueCallback<Uri[]> fileCallback;
  private static final int FILE_CHOOSER = 1001;
  private static final String HOME = "https://ashrujitadvisory.services/";
  @Override public void onCreate(Bundle state) {
    super.onCreate(state);
    getWindow().setStatusBarColor(android.graphics.Color.rgb(5,11,20));
    getWindow().setNavigationBarColor(android.graphics.Color.rgb(5,11,20));
    webView = new WebView(this);
    webView.setBackgroundColor(android.graphics.Color.rgb(5,11,20));
    WebSettings settings = webView.getSettings();
    settings.setJavaScriptEnabled(true);
    settings.setDomStorageEnabled(true);
    settings.setDatabaseEnabled(true);
    settings.setAllowFileAccess(true);
    settings.setAllowContentAccess(true);
    settings.setJavaScriptCanOpenWindowsAutomatically(true);
    settings.setSupportMultipleWindows(false);
    CookieManager.getInstance().setAcceptCookie(true);
    CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);
    webView.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        Uri uri=request.getUrl();
        if ("ashrujitadvisory.services".equals(uri.getHost()) || uri.getHost()!=null && uri.getHost().endsWith(".ashrujitadvisory.services")) return false;
        startActivity(new Intent(Intent.ACTION_VIEW, uri)); return true;
      }
      @Override public void onPageStarted(WebView view,String url,Bitmap icon){ super.onPageStarted(view,url,icon); }
    });
    webView.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
        if(fileCallback!=null) fileCallback.onReceiveValue(null);
        fileCallback=callback;
        Intent intent=params.createIntent();
        try { startActivityForResult(intent, FILE_CHOOSER); } catch(Exception e){ fileCallback=null; return false; }
        return true;
      }
    });
    webView.setDownloadListener((url, userAgent, contentDisposition, mimeType, length) -> {
      DownloadManager.Request request=new DownloadManager.Request(Uri.parse(url));
      request.addRequestHeader("Cookie", CookieManager.getInstance().getCookie(url));
      request.setMimeType(mimeType);
      request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
      request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, URLUtil.guessFileName(url,contentDisposition,mimeType));
      ((DownloadManager)getSystemService(DOWNLOAD_SERVICE)).enqueue(request);
      Toast.makeText(this,"Download started",Toast.LENGTH_SHORT).show();
    });
    setContentView(webView);
    if(state==null) webView.loadUrl(HOME); else webView.restoreState(state);
  }
  @Override protected void onActivityResult(int requestCode,int resultCode,Intent data){
    super.onActivityResult(requestCode,resultCode,data);
    if(requestCode==FILE_CHOOSER && fileCallback!=null){
      Uri[] result=WebChromeClient.FileChooserParams.parseResult(resultCode,data);
      fileCallback.onReceiveValue(result); fileCallback=null;
    }
  }
  @Override protected void onSaveInstanceState(Bundle out){ super.onSaveInstanceState(out); webView.saveState(out); }
  @Override public void onBackPressed(){ if(webView!=null && webView.canGoBack()) webView.goBack(); else super.onBackPressed(); }
}