package com.koibunny.cozycatpuzzle;

import android.app.Instrumentation;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Rect;
import android.os.Bundle;
import android.os.Build;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.webkit.WebView;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.json.*;
import org.junit.Test;
import org.junit.FixMethodOrder;
import org.junit.runners.MethodSorters;
import org.junit.runner.RunWith;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import java.util.ArrayDeque;
import java.util.function.Predicate;
import static org.junit.Assert.*;

@RunWith(AndroidJUnit4.class)
@FixMethodOrder(MethodSorters.NAME_ASCENDING)
public class GameSmokeTest {
    private final Instrumentation instrument=InstrumentationRegistry.getInstrumentation();
    private MainActivity activity;
    private WebView web;
    private File output;
    private final JSONArray completed=new JSONArray();
    private final JSONArray backgrounds=new JSONArray();
    private final JSONObject lifecycleChecks=new JSONObject();
    private void shell(String command) throws Exception {
        try(InputStream in=new android.os.ParcelFileDescriptor.AutoCloseInputStream(instrument.getUiAutomation().executeShellCommand(command))){in.readAllBytes();}
    }

    private String evaluate(String js) throws Exception {
        CountDownLatch latch=new CountDownLatch(1);AtomicReference<String> result=new AtomicReference<>();
        instrument.runOnMainSync(()->web.evaluateJavascript(js,value->{result.set(value);latch.countDown();}));
        assertTrue("JavaScript callback timed out",latch.await(30,TimeUnit.SECONDS));return result.get();
    }
    private JSONObject state() throws Exception {return new JSONObject(evaluate("window.__CAT_TEST__.snapshot()"));}
    private JSONObject audioState() throws Exception {return new JSONObject(evaluate("window.__CAT_TEST__.audioStatus()"));}
    private void checkBackground(int level) throws Exception {
        String[] themes={"window-living-room","garden-greenhouse","seaside-terrace","fireplace-cabin","sunlit-courtyard","twilight-cabin"};
        String[] images={themes[0],themes[1],themes[2],themes[3],themes[1],themes[3]};
        JSONObject info=new JSONObject(evaluate("(()=>{const b=window.__CAT_TEST__.backgroundInfo(),e=document.getElementById('play-area');return{theme:b.theme.id,allLoaded:b.assets.length===6&&b.assets.every(a=>a.loaded&&a.width===1024&&a.height===1024),transparent:b.transparent,data:e.dataset.scene,image:getComputedStyle(e).backgroundImage};})()"));
        String expected=themes[(level-1)/5];
        assertEquals(expected,info.getString("theme"));assertEquals(expected,info.getString("data"));
        assertTrue("Background images did not load offline",info.getBoolean("allLoaded"));
        assertTrue("3D canvas hides the background",info.getBoolean("transparent"));
        assertTrue(info.getString("image").contains(images[(level-1)/5]+".webp"));
        backgrounds.put(new JSONObject().put("level",level).put("theme",expected).put("allLoaded",true).put("transparent",true));
    }
    private void waitForMusic() throws Exception {
        for(int n=0;n<80;n++){JSONObject a=audioState();if(a.getBoolean("playing")&&a.getDouble("musicRms")>.00001)return;SystemClock.sleep(250);}
        fail("Music did not play: "+audioState());
    }
    private void ready() throws Exception {
        for(int n=0;n<120;n++){if("true".equals(evaluate("!!window.__CAT_TEST__")))return;SystemClock.sleep(500);}
        fail("WebView did not start: "+evaluate("document.body.innerText"));
    }
    private float[] point(JSONObject css) throws Exception {
        float width=Float.parseFloat(evaluate("innerWidth"));int[] origin=new int[2];int[] viewWidth=new int[1];
        instrument.runOnMainSync(()->{web.getLocationOnScreen(origin);viewWidth[0]=web.getWidth();});
        float scale=viewWidth[0]/width;return new float[]{origin[0]+(float)css.getDouble("x")*scale,origin[1]+(float)css.getDouble("y")*scale};
    }
    private float[] element(String selector) throws Exception {
        String quoted=JSONObject.quote(selector);
        for(int attempt=0;attempt<50;attempt++){
            String value=evaluate("(()=>{const e=document.querySelector("+quoted+");if(!e)return null;e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();if(!r.width||!r.height)return null;return{x:r.left+r.width/2,y:r.top+r.height/2};})()");
            if(!"null".equals(value))return point(new JSONObject(value));SystemClock.sleep(100);
        }
        throw new AssertionError("Element did not appear: "+selector);
    }
    private void touch(long down,int action,float x,float y) {
        touch(down,action,x,y,false);
    }
    private void touch(long down,int action,float x,float y,boolean systemWindow) {
        MotionEvent.PointerProperties properties=new MotionEvent.PointerProperties();properties.id=0;properties.toolType=MotionEvent.TOOL_TYPE_FINGER;
        MotionEvent.PointerCoords coords=new MotionEvent.PointerCoords();coords.x=x;coords.y=y;coords.pressure=action==MotionEvent.ACTION_UP?0:1;coords.size=1;
        MotionEvent event=MotionEvent.obtain(down,SystemClock.uptimeMillis(),action,1,new MotionEvent.PointerProperties[]{properties},new MotionEvent.PointerCoords[]{coords},0,0,1,1,0,0,InputDevice.SOURCE_TOUCHSCREEN,0);
        if(systemWindow)assertTrue(instrument.getUiAutomation().injectInputEvent(event,true));else instrument.sendPointerSync(event);event.recycle();
    }
    private void tap(String selector) throws Exception {
        float[] p=element(selector);long down=SystemClock.uptimeMillis();touch(down,MotionEvent.ACTION_DOWN,p[0],p[1]);SystemClock.sleep(100);touch(down,MotionEvent.ACTION_UP,p[0],p[1]);SystemClock.sleep(300);
    }
    private void tapUntil(String selector,String condition) throws Exception {
        for(int attempt=0;attempt<3;attempt++){
            if("true".equals(evaluate(condition)))return;
            tap(selector);
            for(int n=0;n<15;n++){if("true".equals(evaluate(condition)))return;SystemClock.sleep(100);}
        }
        fail("Touch action did not complete: "+selector);
    }
    private void place(JSONObject cat) throws Exception {
        String id=cat.getString("id");JSONObject pose=cat.getJSONObject("pose");
        tap("[data-cat=\""+id+"\"]");
        for(int n=0;n<4;n++){
            JSONObject current=state();int rotation=current.getJSONObject("trayRotations").getInt(id);
            if(rotation==pose.getInt("rotation"))break;tap("#rotate-button");
        }
        float[] start=element("[data-cat=\""+id+"\"]");
        float[] end=point(new JSONObject(evaluate("window.__CAT_TEST__.screenForDrop("+JSONObject.quote(id)+","+pose+",'touch')")));
        long down=SystemClock.uptimeMillis();touch(down,MotionEvent.ACTION_DOWN,start[0],start[1]);
        for(int i=1;i<=14;i++){SystemClock.sleep(22);touch(down,MotionEvent.ACTION_MOVE,start[0]+(end[0]-start[0])*i/14,start[1]+(end[1]-start[1])*i/14);}
        touch(down,MotionEvent.ACTION_UP,end[0],end[1]);SystemClock.sleep(200);
        JSONObject actual=state().getJSONObject("placements").optJSONObject(id);
        assertNotNull("Touch placement failed: "+id,actual);
        for(String key:new String[]{"x","y","rotation"})assertEquals(id+" "+key,pose.getInt(key),actual.getInt(key));
    }
    private void screenshot(String name) throws Exception {
        if(activity.isGameForeground()){
            CountDownLatch drawn=new CountDownLatch(1);
            instrument.runOnMainSync(()->web.postVisualStateCallback(SystemClock.uptimeMillis(),new WebView.VisualStateCallback(){
                @Override public void onComplete(long id){web.invalidate();web.postOnAnimation(()->web.postOnAnimation(drawn::countDown));}
            }));
            assertTrue("WebView visual state did not complete",drawn.await(40,TimeUnit.SECONDS));
        }
        SystemClock.sleep(300);Bitmap image=instrument.getUiAutomation().takeScreenshot();assertNotNull(image);
        try(OutputStream stream=new FileOutputStream(new File(output,name))){image.compress(Bitmap.CompressFormat.PNG,100,stream);}image.recycle();
    }
    private AccessibilityNodeInfo nativeNode(Predicate<AccessibilityNodeInfo> match) throws Exception {
        for(int attempt=0;attempt<60;attempt++){
            AccessibilityNodeInfo root=instrument.getUiAutomation().getRootInActiveWindow();
            ArrayDeque<AccessibilityNodeInfo> queue=new ArrayDeque<>();if(root!=null)queue.add(root);
            while(!queue.isEmpty()){
                AccessibilityNodeInfo node=queue.removeFirst();if(node.isVisibleToUser()&&match.test(node))return node;
                for(int i=0;i<node.getChildCount();i++){AccessibilityNodeInfo child=node.getChild(i);if(child!=null)queue.add(child);}
            }
            SystemClock.sleep(250);
        }
        throw new AssertionError("System document control did not appear");
    }
    @Test public void audioControlsAndLifecycle() throws Exception {
        Intent intent=new Intent(instrument.getTargetContext(),MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("smoke_test",true);
        activity=(MainActivity)instrument.startActivitySync(intent);web=activity.getGameWebView();
        output=new File(activity.getExternalFilesDir(null),"smoke");assertTrue(output.mkdirs()||output.isDirectory());
        JSONObject report=new JSONObject().put("passed",false).put("scope","Android emulator; native taps; decoded audio signal and lifecycle, not physical speakers");
        try{
            ready();assertFalse(audioState().getBoolean("unlocked"));
            tapUntil("#settings-button","!!document.getElementById('music-toggle')");waitForMusic();
            report.put("decodedSignalRms",audioState().getDouble("musicRms")).put("loopSeconds",audioState().getDouble("loopSeconds"));
            tapUntil("#music-toggle","!window.__CAT_TEST__.audioStatus().musicEnabled");SystemClock.sleep(200);assertTrue(audioState().getDouble("musicRms")<.00001);
            instrument.sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);SystemClock.sleep(300);tap("#music-button");waitForMusic();
            assertEquals(1,audioState().getInt("sourceStarts"));
            shell("input keyevent 3");for(int n=0;n<40&&activity.isGameForeground();n++)SystemClock.sleep(250);assertFalse(activity.isGameForeground());
            assertEquals("suspended",audioState().getString("contextState"));report.put("backgroundContextSuspended",true);
            shell("am start -W -n com.koibunny.cozycatpuzzle.debug/com.koibunny.cozycatpuzzle.MainActivity");
            for(int n=0;n<40&&!activity.isGameForeground();n++)SystemClock.sleep(250);waitForMusic();assertEquals(1,audioState().getInt("sourceStarts"));
            report.put("foregroundResumesSameTrack",true);
            tapUntil("#settings-button","!!document.getElementById('music-volume')");tap("#music-volume");
            double volume=audioState().getDouble("volume");assertTrue(volume>=.4&&volume<=.6);
            tapUntil("#music-toggle","!window.__CAT_TEST__.audioStatus().musicEnabled");screenshot("audio-settings.png");
            evaluate("window.__CAT_TEST__=undefined;location.reload();true");ready();
            assertFalse(audioState().getBoolean("musicEnabled"));assertEquals(volume,audioState().getDouble("volume"),.001);assertEquals(0,audioState().getInt("sourceStarts"));
            report.put("savedVolume",volume).put("reloadPreservesMusicSettings",true).put("passed",true);
        }catch(Throwable error){report.put("error",error.toString());try{screenshot("audio-failure.png");}catch(Exception ignored){}throw new AssertionError(error);}
        finally{
            try(Writer writer=new OutputStreamWriter(new FileOutputStream(new File(output,"android-audio.json")),StandardCharsets.UTF_8)){writer.write(report.toString(2));}
            instrument.runOnMainSync(()->activity.finish());instrument.waitForIdleSync();
        }
    }
    @Test public void zExportRecordsThroughSystemPicker() throws Exception {
        Intent intent=new Intent(instrument.getTargetContext(),MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("smoke_test",true);
        activity=(MainActivity)instrument.startActivitySync(intent);web=activity.getGameWebView();
        output=new File(activity.getExternalFilesDir(null),"smoke");assertTrue(output.mkdirs()||output.isDirectory());
        JSONObject report=new JSONObject().put("passed",false).put("scope","Android emulator; actual system document picker and JSON read-back");
        try{
            ready();int expected=state().getJSONArray("records").length();
            tapUntil("#settings-button","!!document.getElementById('export-records')");tap("#export-records");
            AccessibilityNodeInfo name=nativeNode(node->String.valueOf(node.getClassName()).endsWith("EditText"));
            Bundle args=new Bundle();args.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE,"cozy-cat-smoke.json");
            assertTrue("Cannot set the document filename",name.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT,args));
            AccessibilityNodeInfo save=nativeNode(node->{String text=String.valueOf(node.getText());return node.isEnabled()&&(text.equalsIgnoreCase("Save")||text.equals("保存"));});
            screenshot("export-picker.png");Rect bounds=new Rect();save.getBoundsInScreen(bounds);
            long down=SystemClock.uptimeMillis();touch(down,MotionEvent.ACTION_DOWN,bounds.centerX(),bounds.centerY(),true);SystemClock.sleep(100);touch(down,MotionEvent.ACTION_UP,bounds.centerX(),bounds.centerY(),true);
            for(int n=0;n<80&&activity.getLastExportUri()==null;n++)SystemClock.sleep(250);
            assertNotNull("System document was not written",activity.getLastExportUri());
            JSONObject exported;
            try(InputStream in=activity.getContentResolver().openInputStream(activity.getLastExportUri())){assertNotNull(in);exported=new JSONObject(new String(in.readAllBytes(),StandardCharsets.UTF_8));}
            assertEquals("1.3-game-0.2",exported.getString("version"));assertEquals(expected,exported.getJSONArray("records").length());
            assertEquals(2,exported.getInt("schemaVersion"));assertEquals("automated-test",exported.getString("source"));
            JSONArray attempts=exported.getJSONArray("attempts");assertTrue("Attempt log missing",attempts.length()>0);
            assertTrue(exported.getString("participantId").length()>0);
            report.put("schemaVersion",2).put("attemptsWrittenAndRead",attempts.length()).put("automatedSourceTagged",true);
            report.put("passed",true).put("systemFilePicker",true).put("recordsWrittenAndRead",expected).put("jsonReadBack",true);
        }catch(Throwable error){
            report.put("error",error.toString());try{screenshot("export-failure.png");}catch(Exception ignored){}throw new AssertionError(error);
        }finally{
            try(Writer writer=new OutputStreamWriter(new FileOutputStream(new File(output,"android-export.json")),StandardCharsets.UTF_8)){writer.write(report.toString(2));}
            instrument.runOnMainSync(()->activity.finish());instrument.waitForIdleSync();
        }
    }
    private void writeReport(boolean passed,String error) throws Exception {
        String model=evaluate("window.__CAT_TEST__ ? window.__CAT_TEST__.modelInfo() : null");
        String snapshot=evaluate("window.__CAT_TEST__ ? window.__CAT_TEST__.snapshot() : null");
        JSONObject report=new JSONObject().put("passed",passed).put("scope","Android emulator; native touch input; not a physical phone")
            .put("android",Build.VERSION.RELEASE).put("sdk",Build.VERSION.SDK_INT).put("device",Build.MODEL)
            .put("webView",WebView.getCurrentWebViewPackage().versionName).put("completed",completed).put("backgrounds",backgrounds)
            .put("model","null".equals(model)?JSONObject.NULL:new JSONObject(model))
            .put("state","null".equals(snapshot)?JSONObject.NULL:new JSONObject(snapshot)).put("lifecycle",lifecycleChecks).put("error",error);
        try(Writer writer=new OutputStreamWriter(new FileOutputStream(new File(output,"android-smoke.json")),StandardCharsets.UTF_8)){writer.write(report.toString(2));}
    }
    @Test public void fullGameWithNativeTouch() throws Exception {
        Intent intent=new Intent(instrument.getTargetContext(),MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("smoke_test",true);
        activity=(MainActivity)instrument.startActivitySync(intent);web=activity.getGameWebView();
        output=new File(activity.getExternalFilesDir(null),"smoke");assertTrue(output.mkdirs()||output.isDirectory());
        try{
            ready();assertEquals(PackageManager.PERMISSION_DENIED,activity.checkSelfPermission("android.permission.INTERNET"));
            assertEquals("true",evaluate("document.documentElement.scrollHeight<=innerHeight && document.getElementById('finish-button').getBoundingClientRect().bottom<=innerHeight"));
            String fixture;
            try(InputStream in=instrument.getContext().getAssets().open("smoke-fixtures.json")){fixture=new String(in.readAllBytes(),StandardCharsets.UTF_8);}
            JSONArray levels=new JSONObject(fixture).getJSONArray("levels");
            for(int i=0;i<levels.length();i++){
                JSONObject level=levels.getJSONObject(i);assertEquals(level.getInt("id"),state().getInt("levelId"));
                checkBackground(level.getInt("id"));
                JSONArray cats=level.getJSONArray("cats");for(int c=0;c<cats.length();c++)place(cats.getJSONObject(c));
                assertTrue("Requirements failed for level "+(i+1),state().getBoolean("canFinish"));
                assertEquals("0",evaluate("document.querySelectorAll('.cat-card.unmet').length"));
                if(i==0||i==4||i==5||i==10||i==15||i==19||i==20||i==25||i==levels.length()-1)screenshot("level-"+(i+1)+".png");
                tapUntil("#finish-button","window.__CAT_TEST__.snapshot().completed.includes("+(i+1)+")");
                assertEquals(i+1,state().getJSONArray("completed").length());completed.put(i+1);
                if(i<levels.length()-1)tapUntil("#next-button","window.__CAT_TEST__.snapshot().levelId==="+(i+2));
                if(i==0){
                    assertEquals("android-foreground",state().getString("clockSource"));
                    shell("input keyevent 3");
                    for(int n=0;n<40&&activity.isGameForeground();n++)SystemClock.sleep(250);
                    assertFalse("Activity did not leave foreground",activity.isGameForeground());
                    long before=activity.getForegroundMillis();SystemClock.sleep(1500);long after=activity.getForegroundMillis();
                    lifecycleChecks.put("backgroundClockDeltaMs",after-before);assertEquals("Android foreground clock advanced in background",before,after);
                    shell("am start -W -n com.koibunny.cozycatpuzzle.debug/com.koibunny.cozycatpuzzle.MainActivity");
                    for(int n=0;n<40&&!activity.isGameForeground();n++)SystemClock.sleep(250);
                    assertTrue(activity.isGameForeground());SystemClock.sleep(250);assertEquals(2,state().getInt("levelId"));
                    lifecycleChecks.put("returnedToSameLevel",true);
                }
            }
            tapUntil("#stay-button","document.getElementById('modal-backdrop').hidden");
            tapUntil("#collection-button","document.querySelectorAll('.collection-card').length===11");
            screenshot("collection.png");instrument.sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);SystemClock.sleep(300);
            tapUntil("#settings-button","!!document.getElementById('sound-toggle')");
            instrument.sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);SystemClock.sleep(300);assertEquals("true",evaluate("document.getElementById('modal-backdrop').hidden"));
            evaluate("window.__CAT_TEST__=undefined;location.reload();true");ready();assertEquals(levels.length(),state().getJSONArray("records").length());checkBackground(levels.length());
            tapUntil("#help-button","!!document.getElementById('help-close')");
            lifecycleChecks.put("reloadPreservesCompletedLevels",true);writeReport(true,"");
        }catch(Throwable error){
            try{screenshot("failure.png");writeReport(false,error.toString());}catch(Exception ignored){}
            throw new AssertionError(error);
        }finally{instrument.runOnMainSync(()->activity.finish());instrument.waitForIdleSync();}
    }
}
