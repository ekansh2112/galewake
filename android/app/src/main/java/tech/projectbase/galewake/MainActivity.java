package tech.projectbase.galewake;

import android.graphics.drawable.ColorDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Window;
import android.webkit.WebView;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  private static final int NAVY = 0xFF07141C;
  private static final long WATCHDOG_MS = 4000L;
  private static final long POLL_MS = 200L;

  private final Handler handler = new Handler(Looper.getMainLooper());
  private volatile boolean firstFrameReady = false;
  private int bootRecoveries = 0;

  @Override
  public void onCreate(Bundle savedInstanceState) {
    SplashScreen splashScreen = SplashScreen.installSplashScreen(this);
    splashScreen.setKeepOnScreenCondition(() -> !firstFrameReady);
    super.onCreate(savedInstanceState);
    paintNavy();
    WebView.setWebContentsDebuggingEnabled(true);
    enableImmersiveMode();
    handler.post(this::pollFirstFrame);
    handler.postDelayed(this::recoverIfBlank, WATCHDOG_MS);
  }

  @Override
  public void onWindowFocusChanged(boolean hasFocus) {
    super.onWindowFocusChanged(hasFocus);
    if (hasFocus) {
      enableImmersiveMode();
    }
  }

  @Override
  public void onDestroy() {
    handler.removeCallbacksAndMessages(null);
    super.onDestroy();
  }

  private void paintNavy() {
    Window window = getWindow();
    window.setBackgroundDrawable(new ColorDrawable(NAVY));
    window.getDecorView().setBackgroundColor(NAVY);
    WebView webView = bridgeWebView();
    if (webView != null) {
      webView.setBackgroundColor(NAVY);
    }
  }

  private WebView bridgeWebView() {
    if (getBridge() == null) {
      return null;
    }
    return getBridge().getWebView();
  }

  private void pollFirstFrame() {
    if (firstFrameReady || isFinishing()) {
      return;
    }
    WebView webView = bridgeWebView();
    if (webView == null) {
      handler.postDelayed(this::pollFirstFrame, POLL_MS);
      return;
    }
    webView.evaluateJavascript(
        "Boolean(window.__galewakeFirstFrame)",
        value -> {
          if ("true".equals(value)) {
            firstFrameReady = true;
            return;
          }
          handler.postDelayed(this::pollFirstFrame, POLL_MS);
        });
  }

  private void recoverIfBlank() {
    if (firstFrameReady || isFinishing()) {
      return;
    }
    bootRecoveries += 1;
    WebView webView = bridgeWebView();
    if (webView != null) {
      paintNavy();
      if (bootRecoveries == 1) {
        webView.reload();
      } else {
        webView.evaluateJavascript(
            "try{sessionStorage.setItem('galewake.renderer','canvas')}catch(e){}",
            ignored -> {
              String appUrl = getBridge().getAppUrl();
              if (appUrl != null && !appUrl.isEmpty()) {
                String join = appUrl.contains("?") ? "&" : "?";
                webView.loadUrl(appUrl + join + "renderer=canvas");
              } else {
                webView.reload();
              }
            });
      }
    }
    if (bootRecoveries < 4) {
      handler.postDelayed(this::recoverIfBlank, WATCHDOG_MS);
    }
  }

  private void enableImmersiveMode() {
    Window window = getWindow();
    WindowCompat.setDecorFitsSystemWindows(window, false);
    WindowInsetsControllerCompat controller =
        WindowCompat.getInsetsController(window, window.getDecorView());
    controller.hide(WindowInsetsCompat.Type.systemBars());
    controller.setSystemBarsBehavior(
        WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
  }
}
