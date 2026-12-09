# راهنمای نصب و استفاده — `dshqdrant-teamMemory`

[دانلود بسته‌های انتشار](https://github.com/pouyaSamie/Qdrant-Team-Memory/releases/latest) · [English](INSTALL_EN.md)

افزونه مستقل **حافظه تیمی پایدار (Persistent Team Memory)**، **جستجوی معنایی کد با AST**، **گارد صرفه‌جویی توکن** و **داشبورد زنده** روی **Qdrant** برای **DeepSeek Harness** — بدون نیاز به سرور پایتون.

---

## ۱. پیش‌نیازها

- **Node.js نسخه ۲۰ به بالا**
- **DeepSeek Harness** (`dsh` CLI / `dsh web` یا نسخه دسکتاپ **DSH Desktop**)
- یک سرویس فعال **Qdrant** — روی همین سیستم (`http://127.0.0.1:6333`) یا از طریق DNS روی سرور دیگر (مثلاً `https://qdrant.yourdomain.com` یا `http://qdrant.internal:6333`)

---

## ۲. نصب افزونه

1. فایل زیپ را اکسترکت کنید و وارد پوشه آن شوید:

   ```sh
   unzip dshqdrant-teamMemory-0.1.0.zip
   cd dshqdrant-teamMemory
   ```

2. فایل `.tgz` موجود در بسته را نصب کنید:

   - **اگر از `dsh web` یا خط فرمان استفاده می‌کنید:**

     ```sh
     dsh plugin --profile web add "$PWD/dshqdrant-teamMemory-0.1.0.tgz"
     ```

     *(اگر پروفایل دیگری استفاده می‌کنید، به جای `web` نام پروفایل خود را بگذارید.)*

   - **اگر از اپلیکیشن DSH Desktop استفاده می‌کنید:**
     در برنامه وارد بخش **Plugins → Add plugin** شوید، فایل `./dshqdrant-teamMemory-0.1.0.tgz` را انتخاب کنید و سپس برنامه را ببندید و دوباره باز کنید.

3. حتماً **DeepSeek Harness** را ری‌استارت کنید تا افزونه و تب‌های جدید لود شوند.

---

## ۳. دسترسی به رابط کاربری (UI)

بعد از ری‌استارت، از ۴ مسیر می‌توانید به پنل افزونه دسترسی داشته باشید:
- **نوار بالای هر گفتگو:** دکمه **`Saved ... tok`** کنار `Cost details` (با کلیک مستقیم وارد تب `Memory` می‌شود).
- **تب گفتگو:** تب **`Memory`** در کنار `Chat | Trajectory | Context | Fleet`.
- **منوی سمت چپ:** گزینه **`Team Memory`**.
- **تنظیمات:** **Settings → `dshqdrant-teamMemory`**.

---

## ۴. تنظیم Qdrant (لوکال یا DNS) و پوشه‌های مجاز

هر سه افزونه (`dshqdrant-teamMemory`، `agyqdrant-teamMemory` و `codexqdrant-teamMemory`) تنظیمات خود را در فایل مشترک `~/.config/qdrant-team-memory/config.json` ذخیره می‌کنند.

1. وارد تب **`Configuration`** شوید.
2. در بخش **Qdrant Connection** آدرس **Qdrant URL** را وارد کنید (حتماً با `http://` یا `https://`):
   - روی همین سیستم: `http://127.0.0.1:6333`
   - سرور ریموت / DNS: مثلاً `https://qdrant.yourdomain.com` یا `https://qdrant.yourdomain.com:6333` یا `http://qdrant.internal:6333`
3. در صورت نیاز، کلید دسترسی را در **Qdrant API Key (optional)** وارد کنید.
4. دکمه **`Test Connection`** را بزنید تا پیام `Connected` را ببینید.
5. در بخش **Embedding Backend**:
   - حالت `auto` به صورت خودکار ابتدا **Ollama** (`bge-m3`)، سپس سرویس سازگار با **OpenAI** و در نهایت امبدر داخلی را بررسی می‌کند. اگر Ollama روی سرور ریموت است، **Ollama URL** را نیز با آدرس DNS تنظیم کنید.
   - مقدار **Vector Dim** (پیش‌فرض `1024`) را متناسب با کالکشن‌های فعلی Qdrant حفظ کنید.
6. روی **`Save Configuration`** کلیک کنید.
7. وارد تب **`Allowlist`** شوید، مسیر پوشه اصلی پروژه‌های خود را وارد کنید (مثلاً `/home/you/projects`) و **`+ Allow (+ subfolders)`** را بزنید تا همه زیرپوشه‌ها خودکار ایندکس شوند. برای مستثنی کردن پوشه‌ها از **`+ Exclude (!)`** یا قرار دادن فایل خالی `.team-memory-ignore` استفاده کنید.

---

## ۵. داشبورد زنده و محاسبه صرفه‌جویی توکن

در تب **`Live Session`** (به‌روزرسانی خودکار هر ۵ ثانیه):
- **انتخاب سشن:** مشاهده سشن فعلی (**This Chat**)، سایر سشن‌ها یا **All Sessions**.
- **کارت Token Savings Spotlight:** نمایش مجموع توکن‌های ذخیره‌شده، مجموع کل همه سشن‌ها، تعداد تقریبی خواندن فایل کامل که از آن جلوگیری شده، برآورد هزینه صرفه‌جویی‌شده، سهم هر پلتفرم (`DSH`، `Antigravity`، `Codex`) و نوار توزیع رنگی.
- **نمودارها و رویدادها:** نمودار دایره‌ای صرفه‌جویی، نمودار خطی/ستونی فعالیت، تاخیر Qdrant بر حسب میلی‌ثانیه، وضعیت مخازن و بررسی جزئیات هر رویداد.

---

## ۶. حذف افزونه و عیب‌یابی

- **حذف:** دستور `dsh plugin --profile web remove dshqdrant-teammemory` را اجرا کرده و DSH را ری‌استارت کنید.
- **عدم نمایش تب `Memory`:** مطمئن شوید پس از نصب، `dsh web` یا **DSH Desktop** را کاملاً بسته و دوباره اجرا کرده‌اید (در Desktop حتماً از مسیر **Plugins → Add plugin** نصب کنید).
- **خطای اتصال DNS به Qdrant:** مطمئن شوید پروتکل (`http://` یا `https://`) در ابتدای آدرس هست، دامنه روی سیستم قابل Resolve است و گواهی HTTPS یا API Key معتبر است.
