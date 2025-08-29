package com.example.minifacebook

import android.accessibilityservice.AccessibilityService
import android.view.accessibility.AccessibilityEvent
import android.util.Log

class MyAccessibilityService : AccessibilityService() {
    private val TAG = "MyAccessibilityService"

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        // Handle accessibility events here
        // For now, just log the event type to confirm the service is working
        event?.let { Log.d(TAG, "Accessibility Event: ${it.eventType}") }
    }

    override fun onInterrupt() {
        Log.d(TAG, "onInterrupt called")
    }
}
