#!/bin/bash
# =============================================
# سكريبت ذكي نهائي Mobile Tracker Free
# نشر Backend, Frontend, Android APK, وربط قاعدة البيانات السحابية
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

# -------- تسجيل الدخول --------
render login
npm install -g netlify-cli
netlify login

# -------- رفع المشروع على GitHub إذا لم يكن موجود --------
cd $PROJECT_PATH
if [ ! -d ".git" ]; then
  git init
  git add .
  git commit -m "Initial commit"
  git branch -M main
  git remote add origin $GITHUB_REPO
  git push -u origin main
fi

# -------- إنشاء Backend على Render --------
render services create web \
  --name $RENDER_SERVICE_NAME \
  --repo $GITHUB_REPO \
  --branch main \
  --env "NODE_ENV=production" \
  --env "DB_URI=$MONGO_URI" \
  --region "ocean" \
  --runtime $NODE_VERSION

SERVICE_URL=$(render services list | grep $RENDER_SERVICE_NAME | awk '{print $2}')
echo "Backend URL: $SERVICE_URL"

# -------- تحديث قاعدة البيانات تلقائيًا --------
echo "☁️ تحديث البيانات إلى MongoDB Atlas..."
node $BACKEND_PATH/convert_db_to_mongo.js 2>/dev/null || echo "⚠️ لم يتم العثور على سكريبت تحويل البيانات، تأكد من وجود convert_db_to_mongo.js"

# -------- تحديث Frontend --------
sed -i "s|http://localhost:3000|$SERVICE_URL|g" $FRONTEND_PATH/*.js
cd $FRONTEND_PATH
netlify deploy --dir=. --prod --site "mobile-tracker-dashboard"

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
cd $APK_PUBLIC_DIR
netlify deploy --dir=. --prod --site "mobile-tracker-apk"
APK_PUBLIC_URL=$(netlify open)

echo "🎉 انتهى النشر النهائي الذكي! Backend, Frontend, Android App جاهزون على الإنترنت."
echo "Backend URL: $SERVICE_URL"
echo "رابط تنزيل APK مباشر: $APK_PUBLIC_URL/mobile-tracker.apk"
