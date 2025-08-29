#!/bin/bash
# =============================================
# نشر Mobile Tracker Free + إنشاء APK + رابط مباشر للتنزيل
# نسخة ذكية ومحسّنة
# =============================================

# -------- إعداد المتغيرات --------
PROJECT_PATH="/home/B/Downloads/Tina/app/mobile-tracker-free"
GITHUB_REPO="https://github.com/username/mobile-tracker-free.git"
RENDER_SERVICE_NAME="mobile-tracker-backend"
NODE_VERSION="18"
MONGO_URI="mongodb+srv://user:password@cluster.mongodb.net/mobiletracker?retryWrites=true&w=majority"

BACKEND_PATH="$PROJECT_PATH/backend"
FRONTEND_PATH="$PROJECT_PATH/frontend"
ANDROID_PATH="$PROJECT_PATH/android-app"
ANDROID_PACKAGE="com.example.mobiletracker"
ANDROID_CONFIG_DIR="$ANDROID_PATH/app/src/main/java/$(echo $ANDROID_PACKAGE | tr '.' '/')"
ANDROID_CONFIG_FILE="$ANDROID_CONFIG_DIR/Config.kt"
ANDROID_BUILD_OUTPUT="$ANDROID_PATH/app/build/outputs/apk/release/app-release.apk"

APK_PUBLIC_DIR="$PROJECT_PATH/apk-public"
APK_PUBLIC_HTML="$APK_PUBLIC_DIR/index.html"

# -------- تسجيل الدخول Render --------
echo "🌐 يرجى تسجيل الدخول إلى Render..."
render login
read -p "اضغط Enter بعد إتمام المصادقة على المتصفح..."

# -------- رفع المشروع على GitHub إذا لم يكن مرفوع --------
cd $PROJECT_PATH
if [ ! -d ".git" ]; then
  git init
  git add .
  git commit -m "Initial commit"
  git branch -M main
  git remote add origin $GITHUB_REPO
  git push -u origin main
fi

# -------- إنشاء/الحصول على Backend على Render --------
EXISTING_SERVICE=$(render services list --json | jq -r ".[] | select(.name==\"$RENDER_SERVICE_NAME\") | .id")
if [ -z "$EXISTING_SERVICE" ]; then
  echo "🚀 إنشاء Backend جديد على Render..."
  SERVICE_JSON=$(render services create web \
    --name $RENDER_SERVICE_NAME \
    --repo $GITHUB_REPO \
    --branch main \
    --env "NODE_ENV=production" \
    --env "DB_URI=$MONGO_URI" \
    --region "ocean" \
    --runtime $NODE_VERSION \
    --json)
  SERVICE_ID=$(echo $SERVICE_JSON | jq -r '.id')
else
  SERVICE_ID="$EXISTING_SERVICE"
fi

# الحصول على URL النهائي للـ Backend
SERVICE_URL=$(render services get $SERVICE_ID --json | jq -r '.service.serviceDetails.url')
echo "✅ Backend URL: $SERVICE_URL"

# -------- تحديث Frontend --------
echo "🔧 تحديث روابط Frontend..."
sed -i "s|http://localhost:3000|$SERVICE_URL|g" $FRONTEND_PATH/*.js

# -------- نشر Frontend على Netlify --------
cd $FRONTEND_PATH
npm install -g netlify-cli
echo "🌐 يرجى تسجيل الدخول إلى Netlify..."
netlify login
read -p "اضغط Enter بعد إتمام المصادقة على المتصفح..."
# قم بإنشاء موقع جديد إذا لم يكن موجود (أو استخدم site ID موجود)
NETLIFY_SITE_NAME="mobile-tracker-dashboard"
netlify sites:create --name $NETLIFY_SITE_NAME || echo "الموقع موجود مسبقًا"
netlify deploy --dir=. --prod --site $NETLIFY_SITE_NAME --json > deploy_frontend.json
FRONTEND_URL=$(jq -r '.url' deploy_frontend.json)
echo "✅ Frontend URL: $FRONTEND_URL"

# -------- إنشاء/تحديث Config.kt --------
mkdir -p $ANDROID_CONFIG_DIR
if [ ! -f "$ANDROID_CONFIG_FILE" ]; then
  cat <<EOL > $ANDROID_CONFIG_FILE
package $ANDROID_PACKAGE

object Config {
    const val BASE_URL = "$SERVICE_URL"
}
EOL
else
  sed -i "s|const val BASE_URL = \".*\"|const val BASE_URL = \"$SERVICE_URL\"|g" $ANDROID_CONFIG_FILE
fi
echo "✅ Config.kt محدث."

# -------- توليد APK --------
cd $ANDROID_PATH
./gradlew clean assembleRelease
if [ ! -f "$ANDROID_BUILD_OUTPUT" ]; then
  echo "❌ فشل توليد APK"
  exit 1
fi
echo "✅ APK جاهز: $ANDROID_BUILD_OUTPUT"

# -------- إنشاء رابط تنزيل مباشر --------
mkdir -p $APK_PUBLIC_DIR
cp $ANDROID_BUILD_OUTPUT $APK_PUBLIC_DIR/mobile-tracker.apk

cat <<EOL > $APK_PUBLIC_HTML
<!DOCTYPE html>
<html>
<head>
  <title>Download Mobile Tracker Free</title>
</head>
<body style="text-align:center; margin-top:50px;">
  <h1>Mobile Tracker Free</h1>
  <p>اضغط الزر أدناه لتحميل وتثبيت التطبيق:</p>
  <a href="mobile-tracker.apk" download style="padding:15px 30px; background-color:#4CAF50; color:white; font-size:18px; text-decoration:none; border-radius:8px;">Download & Install APK</a>
</body>
</html>
EOL

# نشر رابط APK على Netlify
NETLIFY_APK_SITE="mobile-tracker-apk"
netlify sites:create --name $NETLIFY_APK_SITE || echo "الموقع موجود مسبقًا"
cd $APK_PUBLIC_DIR
netlify deploy --dir=. --prod --site $NETLIFY_APK_SITE --json > deploy_apk.json
APK_PUBLIC_URL=$(jq -r '.url' deploy_apk.json)/mobile-tracker.apk

echo "✅ رابط تنزيل APK مباشر: $APK_PUBLIC_URL"

echo "🎉 انتهى النشر الكامل!"
echo "Backend URL: $SERVICE_URL"
echo "Frontend URL: $FRONTEND_URL"
echo "APK Download URL: $APK_PUBLIC_URL"
