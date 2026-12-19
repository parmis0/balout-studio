# نسخهٔ رایگان روی Render

برای نمونه‌کار. سایت روی [Render](https://render.com) است و دیتابیس روی [Neon](https://neon.com)، چون دیتابیس رایگان
خود Render بعد از ۳۰ روز پاک می‌شود. تنظیمات در `render.yaml` است.

## ۱. دیتابیس در Neon

1. یک پروژه بسازید: نام `balout-studio`، منطقهٔ **AWS Europe (Frankfurt)**.
2. **Connect** را بزنید و آدرسی را که با `postgresql://` شروع می‌شود کپی کنید. این آدرس رمز دارد؛ جایی نفرستید.

## ۲. سایت در Render

1. **New ← Blueprint** و بعد مخزن `balout-studio`.
2. سه مقدار را وارد کنید: `DATABASE_URL` (آدرس Neon)، `BOT_TOKEN` و `BOT_OWNER_ID` (همان‌ها که در `.env` هستند).
3. **Deploy Blueprint** را بزنید و صبر کنید تا وضعیت **Live** شود.

یک توکن فقط روی یک سرور کار می‌کند: `BOT_TOKEN` را در `.env` کامپیوترتان خالی کنید.

## ۳. حساب پنل

پلن رایگان Render ترمینال ندارد، پس حساب از کامپیوتر خودتان ساخته می‌شود. در پوشهٔ پروژه، در PowerShell:

```powershell
$env:DATABASE_URL = Read-Host "Neon address"
npm run admin:create
Remove-Item Env:DATABASE_URL
```

## محدودیت‌ها

- بعد از ۱۵ دقیقه بی‌بازدید، سایت و ربات می‌خوابند. بازدید بعدی حدود یک دقیقه طول می‌کشد تا بیدارشان کند.
- اگر سرویسی برای بیدار نگه داشتن می‌گذارید، به `/favicon.svg` سر بزند. `/api/health` دیتابیس را هم بیدار نگه
  می‌دارد و ساعت‌های رایگان Neon تمام می‌شود؛ `/robots.txt` هم سایت خواب را بیدار نمی‌کند.
