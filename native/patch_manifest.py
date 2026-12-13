#!/usr/bin/env python3
"""Adds permissions and the native alarm components to the generated AndroidManifest.xml."""
import sys

path = sys.argv[1]
s = open(path, encoding="utf-8").read()

perms = [
    "android.permission.POST_NOTIFICATIONS",
    "android.permission.SCHEDULE_EXACT_ALARM",
    "android.permission.USE_EXACT_ALARM",
    "android.permission.RECEIVE_BOOT_COMPLETED",
    "android.permission.WAKE_LOCK",
    "android.permission.VIBRATE",
    "android.permission.FOREGROUND_SERVICE",
    "android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK",
    "android.permission.USE_FULL_SCREEN_INTENT",
    "android.permission.SYSTEM_ALERT_WINDOW",
]
perm_xml = "".join('    <uses-permission android:name="%s" />\n' % p for p in perms)

components = '''
        <activity
            android:name=".AlarmActivity"
            android:exported="false"
            android:launchMode="singleTask"
            android:taskAffinity=""
            android:excludeFromRecents="true"
            android:showWhenLocked="true"
            android:turnScreenOn="true"
            android:screenOrientation="portrait"
            android:theme="@android:style/Theme.Material.NoActionBar.Fullscreen" />

        <service
            android:name=".AlarmService"
            android:exported="false"
            android:foregroundServiceType="mediaPlayback" />

        <receiver android:name=".AlarmReceiver" android:exported="false" />

        <receiver android:name=".DhikrReceiver" android:exported="false" />

        <receiver android:name=".AdhkarBubbleReceiver" android:exported="false" />

        <receiver android:name=".BootReceiver" android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
                <action android:name="android.intent.action.QUICKBOOT_POWERON" />
            </intent-filter>
        </receiver>
'''

assert "<application" in s and "</application>" in s, "unexpected manifest"
s = s.replace("<application", perm_xml + "    <application", 1)
s = s.replace("</application>", components + "    </application>", 1)
open(path, "w", encoding="utf-8").write(s)
print(s)
