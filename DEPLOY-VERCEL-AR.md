# نشر مصاري على Vercel (مجاني، من غير كارت)

الوقت: حوالي 15 دقيقة. التكلفة: صفر. هتحتاج: حساب GitHub (عندك)، وقاعدة بيانات Neon (عندك).

## الجزء 1: حدّث الكود على GitHub (5 دقايق)

عندنا 5 ملفات بس هتتغير في ريبو masary-server. الباقي زي ما هو.

الملفات التلاتة دي موجودة بالفعل، هتستبدلها:
1. `package.json` (بره، في الصفحة الرئيسية للريبو)
2. `src/server.js` (جوه فولدر src)
3. `src/db.js` (جوه فولدر src)

الملفين دول جداد:
4. `vercel.json` (بره، في الصفحة الرئيسية)
5. `api/[...path].js` (جوه فولدر جديد اسمه api)

### للملفات 1 و4 (بره)
1. افتح صفحة الريبو الرئيسية ← Add file ← Upload files.
2. اسحب `package.json` و `vercel.json` من فولدر masary-vercel-update (اللي فكيته).
3. تحت دوس Commit changes.

### للملفين 2 و3 (جوه src)
1. في الريبو افتح فولدر `src`.
2. Add file ← Upload files، اسحب `server.js` و `db.js` من فولدر src في masary-vercel-update.
3. Commit changes. (لو سألك عن استبدال الملف القديم، ده المطلوب.)

### للملف 5 (فولدر api)
1. من صفحة الريبو الرئيسية: Add file ← Create new file.
2. في خانة الاسم اكتب بالظبط: `api/[...path].js` (لما تكتب api/ هيتحول لفولدر).
3. افتح الملف `api/[...path].js` من masary-vercel-update بأي برنامج نصوص (Notepad)، انسخ كل اللي جواه والصقه في المربع الكبير.
4. Commit changes.

اتأكد: الريبو بقى فيه فولدر `api` جواه ملف `[...path].js`، وفي الصفحة الرئيسية ملف `vercel.json`.

## الجزء 2: Vercel (8 دقايق)
1. افتح vercel.com/signup واختار Continue with Email (أو Continue with GitHub لو أسهل). لو سألك عن الخطة اختار **Hobby** (المجانية). ممكن يطلب كود تأكيد على الإيميل أو الموبايل.
2. بعد الدخول دوس **Add New…** ← **Project**.
3. هيطلب تربط GitHub: دوس Continue with GitHub وسمح لريبو masary-server.
4. جنب ريبو masary-server دوس **Import**.
5. سيب كل الإعدادات زي ما هي (Framework Preset: Other). متغيّرش حاجة في Build أو Output.
6. افتح قسم **Environment Variables** وضيف 5 متغيرات، كل واحد: اكتب الاسم في Key والقيمة في Value ودوس Add:
   - `DATABASE_URL` : رابط Neon (ابدأ بـ postgresql://). في Neon دوس Connect وسيب Connection pooling شغال وانسخ الرابط.
   - `OWNER_NAME` : Ahmed Zayed
   - `OWNER_PHONE` : +201007114599
   - `OWNER_PASSWORD` : باسورد طويل 12 حرف أو أكتر، سجله في الموبايل
   - `JWT_SECRET` : اكتب أي كلام عشوائي طويل (40 حرف أو أكتر). اختياري، لو سيبته السيرفر هيعمل واحد لوحده.
   الرابط والباسورد تكتبهم هنا بس، **متبعتهمش في أي شات**.
7. دوس **Deploy** واستنى دقيقة أو اتنين لحد ما تشوف Congratulations.

## الجزء 3: جرّب
1. دوس على الصورة أو Visit، هيفتح عنوان شبه `https://masary-server-xxxx.vercel.app`، ده عنوان لوحة التحكم.
2. افتح العنوان وزوّد عليه `/api/health` ولازم يظهر `"status":"ok"`.
3. ارجع للعنوان الرئيسي وادخل برقم الموبايل والباسورد اللي اخترتهم.
4. ابعتلي العنوان بس (من غير أي باسورد).

## مفيش حاجة اسمها نوم
مفيش Ping ولا حاجة تانية. الأول بعد فترة سكون ممكن يتأخر ثانية أو اتنين، وبعدها عادي.

## لو حصل مشكلة
- لو الصفحة بتقول `startup_failed` ومكتوب فيها DATABASE_URL: المتغير مش متسجل. روح Project ← Settings ← Environment Variables ظبطه، وبعدين Deployments ← آخر نشر ← Redeploy.
- لو الـ Deploy فشل: ابعتلي صورة من صفحة الـ Build Logs (اتأكد إن مفيش باسورد ظاهر فيها).
- أي تعديل لاحق على المتغيرات يحتاج Redeploy عشان يشتغل.
