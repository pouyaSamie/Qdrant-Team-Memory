# راهنمای نصب و استفاده — `codexqdrant-teamMemory`

[دانلود بسته‌های انتشار](https://github.com/pouyaSamie/Qdrant-Team-Memory/releases/latest) · [English](INSTALL_EN.md)

افزونه مستقل **حافظه تیمی پایدار**، **جستجوی معنایی کد با AST**، **۴ هوک چرخه حیات Codex** (`SessionStart`, `UserPromptSubmit`, `PreToolUse`, `PostToolUse`) و **داشبورد زنده وضعیت و تنظیمات** روی **Qdrant** برای **OpenAI Codex CLI و Codex Desktop** — بدون نیاز به سرور پایتون.

---

## ۱. پیش‌نیازها

- **Node.js نسخه ۲۰ به بالا**
- **Codex CLI** یا **Codex Desktop**
- یک سرویس فعال **Qdrant** — لوکال (`http://127.0.0.1:6333`) یا از طریق DNS روی سرور ریموت (مثلاً `https://qdrant.yourdomain.com` یا `http://qdrant.internal:6333`)

---

## ۲. نصب افزونه

1. فایل زیپ را اکسترکت کرده و اسکریپت نصب را اجرا کنید:

   ```sh
   unzip codexqdrant-teamMemory-0.1.0.zip
   cd codexqdrant-teamMemory
   chmod +x install.sh
   ./install.sh
   ```

   **اسکریپت `./install.sh` چه کارهایی انجام می‌دهد (کاملاً امن و بدون پاک کردن تنظیمات قبلی):**
   - یک Marketplace محلی در `$CODEX_HOME/marketplaces/local-qdrant-plugins/` می‌سازد و افزونه `codexqdrant-teammemory@local-qdrant-plugins` را به شکل بومی با `codex plugin marketplace add` و `codex plugin add` نصب می‌کند (از `config.toml` نسخه پشتیبان `config.toml.bak-codexqdrant` می‌گیرد؛ و اگر `codex` CLI در PATH نباشد، به صورت خودکار حالت جایگزین `[mcp_servers.codexqdrant_teammemory]` را تنظیم می‌کند).
   - اسکریپت‌های هوک را در `$CODEX_HOME/plugins/codexqdrant-teamMemory/` قرار می‌دهد و ۴ هوک را به `$CODEX_HOME/hooks.json` اضافه می‌کند (بدون حذف هوک‌های قبلی).
   - قوانین راهنمای استفاده را در `$CODEX_HOME/AGENTS.md` اضافه می‌کند.

2. **Codex Desktop** یا **Codex CLI** را **کاملاً ببندید و دوباره باز کنید**.
   - در **Codex Desktop** افزونه در بخش **Customize → Plugins** (`Installed` / `Personal`) با نام **`codexqdrant-teamMemory`** ظاهر می‌شود.
   - برای بررسی از ترمینال:
     ```sh
     codex plugin list -m local-qdrant-plugins
     codex mcp list
     ```

---

## ۳. تنظیم Qdrant (لوکال یا DNS) و پوشه‌های مجاز از UI

هر سه افزونه از فایل تنظیمات مشترک `~/.config/qdrant-team-memory/config.json` استفاده می‌کنند.

1. آدرس **`http://127.0.0.1:8769`** را در مرورگر باز کنید:
   - با راه‌اندازی سرور MCP در Codex به صورت خودکار اجرا می‌شود، یا می‌توانید دستی اجرا کنید:
     ```sh
     node ~/.codex/plugins/codexqdrant-teamMemory/bin/config-ui.mjs
     ```
2. وارد تب **`Configuration`** شوید.
3. در بخش **Qdrant Connection** آدرس **Qdrant URL** را وارد کنید (حتماً همراه با `http://` یا `https://`):
   - لوکال: `http://127.0.0.1:6333`
   - ریموت / DNS: مثلاً `https://qdrant.yourdomain.com` یا `https://qdrant.yourdomain.com:6333` یا `http://qdrant.internal:6333`
4. در صورت نیاز **Qdrant API Key (optional)** را وارد نمایید.
5. دکمه **`Test Qdrant Connection`** را بزنید تا وضعیت `Connected` نمایش داده شود.
6. در بخش **Embedding Backend** در صورت نیاز **Ollama URL** ریموت یا **OpenAI-Compat Base URL** را تنظیم کرده (پیش‌فرض `auto`) و **Vector Dim** (`1024`) را مطابق کالکشن‌های موجود نگه دارید.
7. دکمه **`Save Configuration`** را بزنید.
8. وارد تب **`Allowlist`** شوید و پوشه(های) پروژه‌هایی که در Codex باز می‌کنید (مثلاً `/home/you/projects`) را با **`+ Allow (+ subfolders)`** اضافه کنید. فقط پروژه‌های مجاز ایندکس می‌شوند.

---

## ۴. داشبورد زنده و هوک‌های Codex

- **تب `Live Session` (آپدیت خودکار هر ۵ ثانیه):** کارت **Token Savings Spotlight** (مجموع توکن‌های ذخیره‌شده سشن و کل، فایل‌های کامل خوانده‌نشده، برآورد هزینه، تفکیک پلتفرم و نوار توزیع)، نمودار دایره‌ای، تایم‌لاین و بررسی رویدادها.
- **هوک‌ها (`~/.codex/hooks.json`):**
  - `SessionStart`: تزریق خلاصه مخزن و حافظه‌ها + ایندکس خودکار در پس‌زمینه.
  - `UserPromptSubmit`: تزریق راهنمای نمادهای مرتبط از Qdrant + یادآور `handoff` در تردهای طولانی.
  - `PreToolUse`: جلوگیری از خواندن تکراری یا فایل‌های بزرگ در `Read`/`read_file` + فشرده‌سازی خروجی با `rtk` (در صورت نصب بودن).
  - `PostToolUse`: به‌روزرسانی خودکار ایندکس کد پس از ویرایش فایل‌ها.

---

## ۵. حذف و عیب‌یابی

- **حذف تمیز:** اسکریپت `~/.codex/plugins/codexqdrant-teamMemory/uninstall.sh` را اجرا کنید (فقط تنظیمات این افزونه حذف می‌شود و سایر تنظیمات `config.toml`، `hooks.json` و `AGENTS.md` دست‌نخورده می‌ماند).
- **دیده نشدن افزونه در Codex Desktop:** برنامه Codex Desktop را کاملاً Quit کنید (نه فقط مینیمایز) و دوباره باز کنید.
- **ایندکس نشدن یک پروژه:** مسیر پروژه یا پوشه والد آن را در تب **`Allowlist`** در آدرس `http://127.0.0.1:8769` اضافه کنید.
