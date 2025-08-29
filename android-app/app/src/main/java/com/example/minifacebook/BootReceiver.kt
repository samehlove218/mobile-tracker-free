package com.example.minifacebook

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

class BootReceiver : BroadcastReceiver() {
    private val TAG = "BootReceiver"

    override fun onReceive(context: Context, intent: Intent) {
        if (Intent.ACTION_BOOT_COMPLETED == intent.action) {
            Log.d(TAG, "Boot completed, starting CallRecordingService")
            val serviceIntent = Intent(context, CallRecordingService::class.java)
            context.startService(serviceIntent)
        }
    }
}
