package com.maru.toto;
import android.app.Activity;
import android.os.Bundle;
import android.os.Build;
import android.graphics.Insets;
import org.json.JSONTokener;
import android.os.Handler;
import android.os.Looper;
import android.webkit.*;
import android.widget.*;
import android.view.*;
import android.graphics.Color;
import android.content.*;
import android.net.Uri;
import java.io.*;
import java.net.*;
import javax.net.ssl.HttpsURLConnection;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;

public class MainActivity extends Activity {
  private static final String URL="https://raw.githubusercontent.com/skytins3-png/maru-sports-analyzer/main/maru-toto-webapp/index.html";
  private static final String BASE="https://raw.githubusercontent.com/skytins3-png/maru-sports-analyzer/main/maru-toto-webapp/";
  private final Handler handler=new Handler(Looper.getMainLooper());
  private final ExecutorService worker=Executors.newSingleThreadExecutor();
  private WebView web; private TextView status; private String currentHash=""; private boolean busy=false, first=true;
  private final Runnable poll=new Runnable(){public void run(){check(false);handler.postDelayed(this,300000);}};
  private File cache(){return new File(getFilesDir(),"maru-current.html");}
  private byte[] read(InputStream in)throws Exception {try(InputStream s=in;ByteArrayOutputStream b=new ByteArrayOutputStream()){byte[] x=new byte[8192];int n;while((n=s.read(x))!=-1){if(b.size()+n>3000000)throw new IOException("size limit");b.write(x,0,n);}return b.toByteArray();}}
  private String hash(byte[] data)throws Exception {byte[] h=MessageDigest.getInstance("SHA-256").digest(data);StringBuilder s=new StringBuilder();for(byte b:h)s.append(String.format("%02x",b&255));return s.toString();}
  private boolean valid(String s){return s.startsWith("<!doctype html>")&&s.contains("MARU TOTO")&&s.contains("</html>")&&s.contains("<script");}
  private void show(byte[] bytes)throws Exception {String h=hash(bytes);String html=new String(bytes,StandardCharsets.UTF_8);if(!valid(html))throw new IOException("invalid application");currentHash=h;web.loadDataWithBaseURL(BASE,html,"text/html","UTF-8",null);}
  @Override public void onCreate(Bundle b){super.onCreate(b);
    LinearLayout root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setBackgroundColor(Color.rgb(16,45,81));
    LinearLayout bar=new LinearLayout(this);bar.setGravity(Gravity.CENTER_VERTICAL);bar.setPadding(12,8,12,8);
    status=new TextView(this);status.setTextColor(Color.WHITE);status.setText("MARU TOTO · 시작");status.setTextSize(12);status.setMaxLines(2);
    bar.addView(status,new LinearLayout.LayoutParams(0,-2,1));
    Button refresh=new Button(this);refresh.setText("갱신");refresh.setOnClickListener(v->check(true));bar.addView(refresh,new LinearLayout.LayoutParams(-2,-2));
    Button save=new Button(this);save.setText("저장");save.setOnClickListener(v->saveCanvas());bar.addView(save,new LinearLayout.LayoutParams(-2,-2));
    root.addView(bar);web=new WebView(this);root.addView(web,new LinearLayout.LayoutParams(-1,0,1));setContentView(root);
    // Android 15+ edge-to-edge: keep controls out of status/navigation bars and cutouts.
    if(Build.VERSION.SDK_INT>=30){root.setOnApplyWindowInsetsListener((v,insets)->{Insets i=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());v.setPadding(i.left,i.top,i.right,i.bottom);return insets;});root.requestApplyInsets();}else{root.setFitsSystemWindows(true);}
    getWindow().setStatusBarColor(Color.rgb(16,45,81));
    WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setSupportMultipleWindows(false);
    web.setWebChromeClient(new WebChromeClient());
    web.setWebViewClient(new WebViewClient(){
      @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest request){Uri u=request.getUrl();if(!request.isForMainFrame())return false;if("https".equals(u.getScheme())){try{startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(Exception ignored){}}return true;}
    });
    web.setDownloadListener((url,ua,disposition,mime,len)->{try{
      if(url.startsWith("data:image/png;base64,")){byte[] png=android.util.Base64.decode(url.substring(22),android.util.Base64.DEFAULT);if(png.length<8||png.length>12000000||png[0]!=(byte)137||png[1]!=80||png[2]!=78||png[3]!=71)throw new IOException("PNG invalid");
      ContentValues cv=new ContentValues();cv.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME,"MARU_TOTO_"+System.currentTimeMillis()+".png");cv.put(android.provider.MediaStore.MediaColumns.MIME_TYPE,"image/png");cv.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH,"Pictures/MARU_TOTO");
      Uri out=getContentResolver().insert(android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI,cv);if(out==null)throw new IOException("save failed");try(OutputStream o=getContentResolver().openOutputStream(out)){o.write(png);}Toast.makeText(this,"갤러리에 저장됨",Toast.LENGTH_SHORT).show();}
      else Toast.makeText(this,"이 다운로드 형식은 앱에서 지원하지 않습니다",Toast.LENGTH_SHORT).show();
    }catch(Exception e){Toast.makeText(this,"저장 실패",Toast.LENGTH_SHORT).show();}});
    try{if(cache().exists())show(read(new FileInputStream(cache())));else show(read(getAssets().open("index.html")));}catch(Exception e){status.setText("초기 파일 오류 · 서버 확인");}
    check(false);
  }
  private void saveCanvas(){
    web.evaluateJavascript("(function(){var c=document.getElementById('canvas33');return c&&!c.hidden?c.toDataURL('image/png'):''})()",value->{
      Uri out=null;
      try{Object parsed=new JSONTokener(value).nextValue();if(!(parsed instanceof String))throw new IOException("no canvas");
        String data=(String)parsed;if(!data.startsWith("data:image/png;base64,")){Toast.makeText(this,"먼저 분석표를 열어 주세요",Toast.LENGTH_SHORT).show();return;}
        byte[] png=android.util.Base64.decode(data.substring(22),android.util.Base64.DEFAULT);
        if(png.length<8||png.length>12000000||png[0]!=(byte)137||png[1]!=80||png[2]!=78||png[3]!=71)throw new IOException("invalid PNG");
        ContentValues cv=new ContentValues();cv.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME,"MARU_TOTO_"+System.currentTimeMillis()+".png");cv.put(android.provider.MediaStore.MediaColumns.MIME_TYPE,"image/png");cv.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH,"Pictures/MARU_TOTO");cv.put(android.provider.MediaStore.MediaColumns.IS_PENDING,1);
        out=getContentResolver().insert(android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI,cv);if(out==null)throw new IOException("save failed");
        try(OutputStream o=getContentResolver().openOutputStream(out)){if(o==null)throw new IOException("no output");o.write(png);}
        ContentValues done=new ContentValues();done.put(android.provider.MediaStore.MediaColumns.IS_PENDING,0);getContentResolver().update(out,done,null,null);
        Toast.makeText(this,"갤러리에 저장됨",Toast.LENGTH_SHORT).show();
      }catch(Exception e){if(out!=null)getContentResolver().delete(out,null,null);Toast.makeText(this,"저장 실패",Toast.LENGTH_SHORT).show();}
    });
  }
  @Override protected void onResume(){super.onResume();handler.removeCallbacks(poll);handler.postDelayed(poll,300000);if(!first)check(false);first=false;}
  @Override protected void onPause(){handler.removeCallbacks(poll);super.onPause();}
  @Override protected void onDestroy(){handler.removeCallbacks(poll);worker.shutdownNow();super.onDestroy();}
  private void check(boolean manual){if(busy||isFinishing())return;busy=true;status.setText("MARU TOTO · 버전 확인 중");
    worker.execute(()->{try{
      HttpsURLConnection c=(HttpsURLConnection)new URL(URL+"?maru="+System.currentTimeMillis()).openConnection();c.setConnectTimeout(15000);c.setReadTimeout(20000);c.setInstanceFollowRedirects(false);c.setUseCaches(false);byte[] data;try{if(c.getResponseCode()!=200)throw new IOException("HTTP "+c.getResponseCode());data=read(c.getInputStream());}finally{c.disconnect();}
      String html=new String(data,StandardCharsets.UTF_8);if(!valid(html))throw new IOException("invalid update");String h=hash(data);
      File temp=new File(getFilesDir(),"maru-next.html");try(FileOutputStream out=new FileOutputStream(temp)){out.write(data);out.getFD().sync();}if(!temp.renameTo(cache()))throw new IOException("cache update failed");
      runOnUiThread(()->{try{if(isFinishing())return;if(!h.equals(currentHash))show(data);else if(manual)web.evaluateJavascript("document.getElementById('refresh33')?.click()",null);status.setText("MARU TOTO · 서버 최신 "+h.substring(0,7));}catch(Exception e){status.setText("업데이트 오류 · 기존 화면 유지");}finally{busy=false;}});
    }catch(Exception e){runOnUiThread(()->{busy=false;if(!isFinishing())status.setText("연결 실패 · 마지막 버전 유지");});}});
  }
}
