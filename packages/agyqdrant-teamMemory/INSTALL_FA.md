# راهنمای نصب و استفاده — `agyqdrant-teamMemory`

[دانلود بسته‌های انتشار](https://github.com/pouyaSamie/Qdrant-Team-Memory/releases/latest) · [English](INSTALL_EN.md)

افزونه مستقل **حافظه تیمی پایدار**، **جستجوی معنایی کد با AST**، **هوک‌های کاهش مصرف توکن** و **داشبورد وب تنظیمات و وضعیت زنده** روی **Qdrant** برای **Antigravity** — بدون نیاز به سرور پایتون.

---

## ۱. پیش‌نیازها

- **Node.js نسخه ۲۰ به بالا**
- **Antigravity**
- یک سرویس فعال **Qdrant** — لوکال (`http://127.0.0.1:6333`) یا از طریق DNS روی سرور ریموت (مثلاً `https://qdrant.yourdomain.com` یا `http://qdrant.internal:6333`)

---

## ۲. نصب افزونه

1. فایل زیپ را اکسترکت کرده و اسکریپت نصب را اجرا کنید:

   ```sh
   unzip agyqdrant-teamMemory-0.1.0.zip
   cd agyqdrant-teamMemory
   chmod +x install.sh
   ./install.sh
   ```

2. برنامه **Antigravity** را باز یا ریلود کنید — افزونه در مسیر **Customizations → Plugins** با نام `agyqdrant-teamMemory` نمایش داده می‌شود (در مسیر واقعی `~/.gemini/config/plugins/agyqdrant-teamMemory/`).

*(نکته: اگر قبلاً نسخه قدیمی `team-memory` روی Antigravity نصب و فعال داشته‌اید، از صفحه Customizations آن را غیرفعال کنید تا هوک‌ها تکراری اجرا نشوند.)*

---

## ۳. تنظیم Qdrant (لوکال یا DNS) و پوشه‌های مجاز از UI

هر سه افزونه از فایل تنظیمات مشترک `~/.config/qdrant-team-memory/config.json` استفاده می‌کنند.

1. در مرورگر آدرس **`http://127.0.0.1:8769`** را باز کنید:
   - هنگام شروع سرور MCP در Antigravity به صورت خودکار اجرا می‌شود.
   - همچنین می‌توانید از ایجنت بخواهید `/configure` را اجرا کند یا دستی با دستور زیر بالا بیاورید:
     ```sh
     node ~/.gemini/config/plugins/agyqdrant-teamMemory/bin/config-ui.mjs
     ```
2. وارد تب **`Configuration`** شوید.
3. در بخش **Qdrant Connection** آدرس **Qdrant URL** را وارد کنید (حتماً همراه با `http://` یا `https://`):
   - لوکال: `http://127.0.0.1:6333`
   - ریموت / DNS: مثلاً `https://qdrant.yourdomain.com` یا `https://qdrant.yourdomain.com:6333` یا `http://qdrant.internal:6333`
4. در صورت نیاز **Qdrant API Key (optional)** را پر کنید.
5. دکمه **`Test Qdrant Connection`** را بزنید و مطمئن شوید `Connected` نمایش داده شود.
6. در بخش **Embedding Backend**:
   - حالت `auto` ابتدا Ollama (`bge-m3`)، سپس OpenAI-compat و در نهایت امبدر داخلی را انتخاب می‌کند. در صورت ریموت بودن Ollama، فیلد **Ollama URL** را با آدرس DNS تنظیم کنید و **Vector Dim** (`1024`) را مطابق کالکشن‌های موجود نگه دارید.
7. دکمه **`Save Configuration`** را بزنید.
8. در تب **`Allowlist`** مسیر پوشه اصلی پروژه‌ها را وارد کرده و **`+ Allow (+ subfolders)`** را بزنید (همه زیرپوشه‌ها و پروژه‌های جدید داخل آن خودکار پوشش داده می‌شوند؛ برای مستثنی کردن از **`+ Exclude (!)`** یا فایل `.team-memory-ignore` استفاده کنید).

---

## ۴. داشبورد زنده، هوک‌ها و اسکیل‌ها

- **تب `Live Session` (آپدیت خودکار هر ۵ ثانیه):** نمایش کارت **Token Savings Spotlight** (توکن‌های ذخیره‌شده سشن و کل، فایل‌های کامل خوانده‌نشده، برآورد هزینه، تفکیک پلتفرم و نوار توزیع)، نمودار دایره‌ای و تایم‌لاین و جزئیات رویدادها.
- **هوک‌ها (`hooks.json`):** `SessionStart` (تزریق خلاصه مخزن + ایندکس پس‌زمینه)، `PreInvocation` (تزریق راهنمای نمادهای کد + یادآور handoff)، `PreToolUse` روی `read_file` (جلوگیری از خواندن تکراری یا فایل‌های خیلی بزرگ) و `run_command` (بازنویسی با `rtk` در صورت نصب بودن)، و `PostToolUse` (ایندکس افزایشی بعد از ویرایش).
- **اسکیل‌ها:** `/configure` و `/handoff`.

---

## ۵. حذف و عیب‌یابی

- **حذف:** پوشه `~/.gemini/config/plugins/agyqdrant-teamMemory` را پاک کنید یا از بخش Customizations غیرفعال نمایید.
- **باز نشدن `http://127.0.0.1:8769` قبل از شروع چت:** دستور `node ~/.gemini/config/plugins/agyqdrant-teamMemory/bin/config-ui.mjs` را اجرا کنید.
- **فعال نشدن هوک‌ها:** مطمئن شوید نصب با `./install.sh` (نه symlink) انجام شده و Antigravity ریلود شده است.
