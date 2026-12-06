# _backend — نسخة من اللي شغال على Firebase (مش جزء من الموقع)

الفولدر ده اسمه بيبدأ بـ `_` علشان GitHub Pages **مايعرضوش** على الموقع.
بس المستودع نفسه **عام**: ممنوع يتحط هنا أي باسورد أو توكن أو مفتاح سري.
(توكن تليجرام ورقم الجروب محفوظين في Secret Manager على جوجل، مش في الكود.)

| الملف / الفولدر | إيه هو | منشور فين |
|---|---|---|
| `firestore.rules` | قواعد Firestore (مين يقرا ويكتب إيه) | Firebase Console ← Firestore ← Rules |
| `functions-push/` | إشعارات الموبايل (تطبيق Operation): يوم تصوير جديد، حلقات اتضافت ليوم، تسليم جديد، نتيجة المشاهدة، توزيع حلقات على مونتير | مجموعة الـ functions اسمها `push`، بتتنشر من Cloud Shell (`~/prg-push`) |
| `functions-main/` | تليجرام، تغيير باسورد مستخدم من الأدمن، و`delivered` (حالة تسليم الحلقات المتصوّرة) | مجموعة الـ functions اسمها `default`، اتنشرت من الماك (`~/prg-notify`) |

كل الـ functions في `europe-west1`، مشروع `prg-screening`.

## لو احتجت تنشر تاني

**القواعد:** افتح `firestore.rules` ← انسخ كله ← Firebase Console ← Firestore Database ← Rules ← الصق مكان القديم ← Publish.

**إشعارات الموبايل** (من https://shell.cloud.google.com/?project=prg-screening):
```
cd ~/prg-push && firebase deploy --only functions:push --project prg-screening
```
لو `~/prg-push` مش موجود: انسخ `functions-push/` كله لـ `~/prg-push`، وبعدين `cd ~/prg-push/push && npm install && cd ..` وانشر بنفس الأمر.

**تليجرام والباسورد و delivered:** انسخ `functions-main/` لأي جهاز عليه Firebase CLI (أو Cloud Shell)، وبعدين:
```
cd functions && npm install && cd .. && firebase deploy --only functions:default --project prg-screening
```

> كل مجموعة بتتنشر لوحدها ومش بتلمس التانية. لو النشر سألك «delete … functions?» جاوب **N**.

## آخر تحديث
- القواعد: 6 ديسمبر 2026 (الـ Senior Post Producer بيسلّم + إشعار المونتيرين `editsNotify`).
- functions-push: 6 ديسمبر 2026 (`notifyEditsAssigned` + يوم التصوير للـ Senior Post Producer + عنوان «🎞️»).
- functions-main: آخر نسخة على الماك (1 ديسمبر 2026: `trackDelivered` و`rebuildDelivered`).
