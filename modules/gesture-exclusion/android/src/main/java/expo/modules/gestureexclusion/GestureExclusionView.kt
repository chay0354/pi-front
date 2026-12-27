package expo.modules.gestureexclusion

import android.content.Context
import android.graphics.Rect
import android.os.Build
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView

/** An empty view: a drag that starts on it is not taken as the system's Back swipe. */
class GestureExclusionView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
    super.onLayout(changed, l, t, r, b)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      systemGestureExclusionRects = listOf(Rect(0, 0, r - l, b - t))
    }
  }
}
