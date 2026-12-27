# African Village, Flensburg

موقع لصالون الشعر مع نظام إدارة كامل مربوط فيه: مواعيد، زبائن، حسابات، أسعار، دوام، عطل وصور.
الصالون يتحكم بكل شي من لوحة وحدة، بدون مبرمج.

- الموقع للزبائن: https://nexaura876.github.io/african-village/
- لوحة الصالون: https://nexaura876.github.io/african-village/admin.html

> **الوضع الحالي: معاينة.** الموقع واللوحة شغالين للتجربة ببيانات خيالية.
> الطلبات توصل للصالون فعليا بعد خطوة "ربط قاعدة البيانات" تحت.

## ربط الدومين

الترتيب مهم: أول شي GitHub، بعدها شركة الدومين.

1. **بـ GitHub** (لازم دخول على هذا المستودع): Settings، بعدها Pages، بعدها Custom domain. اكتب الدومين واضغط Save.
2. **عند شركة الدومين**، بصفحة DNS، امسح أي سجل A أو AAAA أو CNAME قديم لنفس الاسم، وأضف هدول:

   | Type | Name | Value |
   |---|---|---|
   | A | @ | 185.199.108.153 |
   | A | @ | 185.199.109.153 |
   | A | @ | 185.199.110.153 |
   | A | @ | 185.199.111.153 |
   | AAAA | @ | 2606:50c0:8000::153 |
   | AAAA | @ | 2606:50c0:8001::153 |
   | AAAA | @ | 2606:50c0:8002::153 |
   | AAAA | @ | 2606:50c0:8003::153 |
   | CNAME | www | nexaura876.github.io |

3. استنى. ممكن ياخد لحد 24 ساعة.
4. ارجع لنفس الصفحة بـ GitHub وفعّل **Enforce HTTPS**.

ما في شي يتغير بالملفات. نفس الموقع ونفس اللوحة يفتحوا على الدومين الجديد.

## ربط قاعدة البيانات (Supabase)

هاي مرة وحدة، للمبرمج:

1. مشروع جديد، المنطقة **Frankfurt**.
2. SQL Editor: شغّل ملف [`supabase/schema.sql`](supabase/schema.sql) كامل، مرة وحدة.
3. Edge Functions: انشر [`supabase/functions/notify`](supabase/functions/notify/index.ts) باسم `notify`، مع إطفاء Verify JWT. بعدها افتح رابطها مرة وحدة، وهي تجهز مفاتيحها لحالها.
4. Authentication، بعدها Users، بعدها Add user: إيميل وباسوورد الصالون.
5. SQL Editor، مع إيميل الصالون:
   ```sql
   insert into public.admins select id from auth.users where email = 'EMAIL';
   ```
6. Authentication، بعدها Sign In / Providers: أطفئ **Allow new users to sign up**. (أو `supabase config push`، الإعدادات جاهزة بملف [`supabase/config.jsonc`](supabase/config.jsonc).)
7. انسخ Project URL والمفتاح العام (publishable) إلى [`js/config.js`](js/config.js). **المفتاح السري ما ينحط بأي ملف هون أبدا**، لأن الملفات ظاهرة للكل.
8. أضف هذا السطر بـ `index.html` و `admin.html` قبل أول `<script>`، بعنوان المشروع:
   ```html
   <link rel="preconnect" href="https://PROJECT.supabase.co" crossorigin>
   ```

## قبل فتح الموقع للناس

كله من لوحة الصالون، والقائمة ظاهرة بأول صفحة فيها:

- الأسعار والمدة (الموجود حاليا أمثلة)
- الدوام والعطل
- صور من شغل الصالون، بموافقة كل شخص ظاهر فيها
- اسم صاحبة أو صاحب المحل بالـ Impressum (إجباري بألمانيا)
- بعدها زر **Website freischalten**: يختفي شريط المعاينة، و Google يقدر يعرض الموقع

## للمبرمج

ملفات ثابتة بدون بناء وبدون مكتبات خارجية. للتجربة على الكمبيوتر: `python -m http.server 4173` من هذا المجلد.

| الملف | الشغل |
|---|---|
| `index.html`, `js/site.js`, `css/style.css` | الموقع بالألماني والإنجليزي والدنماركي |
| `admin.html`, `js/admin.js`, `js/admin-texts.js`, `css/admin.css` | لوحة الصالون |
| `js/api.js` | الاتصال بقاعدة البيانات |
| `js/demo.js` | المعاينة بدون قاعدة بيانات، بنفس القواعد |
| `js/i18n.js`, `js/ui.js`, `js/theme.js` | اللغات، أدوات مشتركة، ليلي وصباحي |
| `supabase/schema.sql` | كل الجداول والقواعد والصلاحيات |
| `supabase/config.jsonc` | إعدادات المشروع: تسجيل مغلق، باسوورد 10 أحرف على الأقل |
| `supabase/functions/notify`, `sw.js` | رسالة على تلفون الصالون عند كل طلب جديد |
| `impressum.html`, `datenschutz.html` | الصفحات القانونية |

قواعد مهمة:

- السعر والمدة والأوقات الفاضية تنحسب بقاعدة البيانات، مو بالمتصفح. ما حدا يقدر يغيرها من برا.
- الحسابات نظرة عامة، **مو صندوق كاش (Kasse)**. لا تضيف خيار "كاش أو كارت" ولا فواتير: البرنامج اللي يسجل دفع كاش بألمانيا يحتاج جهاز حماية معتمد (TSE).
- بعد سنة من الموعد ينمسح الاسم والرقم والملاحظات لحالهم، ويبقى اليوم والستايل والسعر.

الصور: Pexels. الخط: Figtree (OFL). الأيقونات: Phosphor (MIT). الخريطة: © OpenStreetMap contributors (ODbL).
