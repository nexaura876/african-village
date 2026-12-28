# African Village, Flensburg

موقع لصالون الشعر مع نظام إدارة كامل مربوط فيه: مواعيد، زبائن، حسابات، أسعار، دوام، عطل وصور.
الصالون يتحكم بكل شي من لوحة وحدة، بدون مبرمج.

- الموقع للزبائن: https://nexaura876.github.io/african-village/
- لوحة الصالون: https://nexaura876.github.io/african-village/admin.html

> **الوضع الحالي:** مربوط بقاعدة بيانات حقيقية. كل طلب ينحفظ ويوصل للوحة الصالون.
> الأسعار والأوقات الموجودة أمثلة، لهيك شريط المعاينة يبقى فوق لحد ما الصالون يحط أرقامه ويفتح الموقع (تحت: "قبل فتح الموقع للناس").

## Connect the domain

These steps are in English, for the person who buys the domain. The order matters: first GitHub, then the domain company.

1. **On GitHub** (needs the login of the NEXAURA account): open [Settings, Pages](https://github.com/nexaura876/african-village/settings/pages). Type the domain under **Custom domain** and click **Save**.
2. **At the domain company**, on the DNS page: delete the old A, AAAA and CNAME records for `@` and `www`, and any record with a star (`*`). Leave MX records as they are, they belong to e-mail. Then add these:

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

3. Wait. It can take up to 24 hours.
4. Go back to the same page on GitHub and tick **Enforce HTTPS**.

No file has to be changed. The website and the panel (`/admin.html`) open on the new domain, the old address forwards to it, and the salon logs in once more on the new address.

## دخول الصالون

الدخول ينعمل باليد، وما حدا يقدر يسجل من برا. بـ [مشروع Supabase](https://supabase.com/dashboard/project/djvrutxdjhbkhjhhcrrk/auth/users)، بحساب NEXAURA:

Authentication، بعدها Users، بعدها Add user، بعدها **Create new user**: إيميل وباسوورد (10 أحرف أو أكثر)، مع علامة على **Auto Confirm User**. أول مستخدم ينعمل يصير لحاله صاحب اللوحة.

- **تغيير الباسوورد:** من اللوحة نفسها.
- **انتسى الباسوورد:** احذف المستخدم واعمله من جديد. المواعيد والزبائن والحسابات ما تتأثر.
- **شخص ثاني:** اعمل له مستخدم بنفس الطريقة، وبعدها بـ SQL Editor:
  ```sql
  insert into public.admins select id from auth.users where email = 'EMAIL';
  ```

## قاعدة بيانات جديدة

بس إذا احتجت مشروع ثاني. الحالي جاهز وما يحتاج شي.

1. مشروع جديد بـ Supabase، المنطقة **Frankfurt**.
2. Authentication، بعدها Sign In / Providers: أطفئ **Allow new users to sign up**، وبـ Email خلي أقل طول للباسوورد 10. (أو `supabase config push`، الإعدادات جاهزة بملف [`supabase/config.jsonc`](supabase/config.jsonc).)
3. SQL Editor: شغّل ملف [`supabase/schema.sql`](supabase/schema.sql) كامل، مرة وحدة.
4. Edge Functions: انشر [`supabase/functions/notify`](supabase/functions/notify/index.ts) باسم `notify`. بعدها جربها مرة وحدة بزر **Test**، وهي تجهز مفاتيحها لحالها.
5. دخول الصالون، مثل فوق.
6. انسخ Project URL والمفتاح العام (publishable) إلى [`js/config.js`](js/config.js). **المفتاح السري ما ينحط بأي ملف هون أبدا**، لأن الملفات ظاهرة للكل.
7. غيّر العنوان بسطر `preconnect` بـ `index.html` و `admin.html`.

## قبل فتح الموقع للناس

كله من لوحة الصالون، والقائمة ظاهرة بأول صفحة فيها:

- الأسعار والمدة (الموجود حاليا أمثلة)
- الدوام والعطل
- صور من شغل الصالون، بموافقة كل شخص ظاهر فيها
- اسم صاحبة أو صاحب المحل بالـ Impressum (إجباري بألمانيا)
- بعدها زر **Website freischalten**: يختفي شريط المعاينة، و Google يقدر يعرض الموقع

وخارج اللوحة:

- مختص يراجع صفحتين `impressum.html` و `datenschutz.html`
- عقد معالجة بيانات (AVV) بين الصالون و NEXAURA، لأن بيانات الزبائن محفوظة بحساب NEXAURA. العقد مع Supabase [جزء من شروطهم](https://supabase.com/legal/dpa)

## إذا نامت قاعدة البيانات

الخطة المجانية توقف المشروع إذا مر أسبوع تقريبا بدون استعمال. الموقع وقتها يبقى مفتوح ورقم التلفون ظاهر، بس الحجز واللوحة ما يشتغلوا.

- قبلها بحوالي أسبوع يوصل إيميل تحذير لصاحب حساب NEXAURA. يكفي وقتها تفتح المشروع بـ [Supabase](https://supabase.com/dashboard/project/djvrutxdjhbkhjhhcrrk).
- إذا نامت: افتح المشروع واضغط **Resume project**. كل شي يرجع مثل ما كان، لحد سنة من التوقف.
- زيارات كل يوم تخليها صاحية. الخطة المدفوعة Pro ما تنام أبدا.

وحتى ما تنام بالأسابيع الهادية، في فحص تلقائي: [Website check](https://github.com/nexaura876/african-village/actions/workflows/check.yml). يفتح الموقع واللوحة ويسأل القاعدة 4 مرات باليوم، وإذا شي ما رد يبعث GitHub إيميل لحساب NEXAURA. إذا ما تغير شي بهذا المستودع لمدة 60 يوم، GitHub يوقف الفحص لحاله. ترجعه من نفس الصفحة بزر **Enable workflow**.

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
| `.github/workflows/check.yml` | فحص الموقع والقاعدة 4 مرات باليوم |

قواعد مهمة:

- السعر والمدة والأوقات الفاضية تنحسب بقاعدة البيانات، مو بالمتصفح. ما حدا يقدر يغيرها من برا.
- الحسابات نظرة عامة، **مو صندوق كاش (Kasse)**. لا تضيف خيار "كاش أو كارت" ولا فواتير: البرنامج اللي يسجل دفع كاش بألمانيا يحتاج جهاز حماية معتمد (TSE).
- بعد سنة من الموعد ينمسح الاسم والرقم والملاحظات لحالهم، ويبقى اليوم والستايل والسعر.

الصور: Pexels. الخط: Figtree (OFL). الأيقونات: Phosphor (MIT). الخريطة: © OpenStreetMap contributors (ODbL).
