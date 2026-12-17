# Задача №2 — бот @iloyou123_bot → лист «Задача 2»

- Бот: **https://t.me/iloyou123_bot** (`@iloyou123_bot`, id `9181635432`)
- Таблица: https://docs.google.com/spreadsheets/d/1NadifdkrKXRkCJpeujJb3dbn5MP0bn_QX0nLOXTp1vU/edit

Схема: **Telegram → `bot.mjs` (long polling, Node 18+) → Apps Script Web App → лист «Задача 2»**.

## Статус: работает end-to-end ✅

- ✅ бот создан: `@iloyou123_bot` (id `9181635432`), long polling
- ✅ Apps Script развёрнут, URL прописан в `task2/.env.local`
- ✅ бот запущен в режиме **Google Sheets · лист «Задача 2»**
- ✅ проверено записью через код бота: `--self-test` → `{ok:true, row:3}`, строка видна на листе
- ✅ токен только в `.env.local` (в `.gitignore`), в истории git токена нет
- ✅ валидация email, несколько адресов в сообщении, дедупликация, команды `/start`, `/status`, `/id`

Проверка листа (публичный CSV того же файла):

```
"Дата записи","Email","Отправитель",...
"17.12.2026 12:19:46","cline.verify@example.com","cline",...
"17.12.2026 12:20:30","test.user@example.com","self-test",...
```

## Шаг 1. Apps Script (2 минуты, делает владелец таблицы)

1. Открыть таблицу → **Расширения → Apps Script**.
2. Вставить содержимое [`Code.gs`](Code.gs) (в нём уже прописан `SPREADSHEET_ID` этой таблицы) → сохранить.
3. **Развернуть → Новое развёртывание → тип «Веб-приложение»**:
   «Запуск от имени» — **вы**, «У кого есть доступ» — **Все**.
4. Скопировать URL, который заканчивается на **`/exec`**.
5. Вставить его в `task2/.env.local`:

```
SHEETS_WEBHOOK_URL=https://script.google.com/macros/s/XXXX/exec
```

6. Перезапустить бота: `powershell -ExecutionPolicy Bypass -File task2\run-bot.ps1`
   В логе должно появиться: `Режим: Google Sheets · лист «Задача 2» ✅`.

Лист «Задача 2» скрипт создаст сам при первой записи (с шапкой и закреплённой строкой).

## Шаг 2. Проверка

```powershell
node task2/bot.mjs --self-test                 # запись тестовой строки в таблицу
node task2/bot.mjs --simulate "почта a@b.ru"   # прогон обработки сообщения без Telegram
```

В Telegram: отправить боту `/start`, затем любой адрес — он ответит «✅ Записал в Google-таблицу»
и строка появится на листе «Задача 2».

## Прокси (важно для этой машины)

Node не использует системный прокси Windows, поэтому «в лоб» `fetch` висит и бот падает с
`fetch failed`. Здесь включён прокси `127.0.0.1:10809`, и `run-bot.ps1`:

- читает прокси из реестра (`HKCU:\...\Internet Settings`),
- выставляет `HTTP_PROXY` / `HTTPS_PROXY`,
- запускает `node --use-env-proxy bot.mjs` (флаг Node 24),
- перезапускает процесс через 5 секунд, если тот упал.

## Режимы

| Режим | Когда | Куда пишет |
|---|---|---|
| `sheets` | задан `SHEETS_WEBHOOK_URL` | Google-таблица, лист «Задача 2» |
| `demo` | URL не задан | `task2/emails.csv` (чтобы бота можно было проверить сразу) |

## Файлы

```
task2/
├─ bot.mjs        бот: long polling, парсинг email, запись, /start /status /id, --self-test, --simulate
├─ Code.gs        приёмник в Google Sheets (doPost → appendRow на лист «Задача 2»)
├─ run-bot.ps1    запуск с прокси и автоперезапуском
├─ .env.example   образец конфига
└─ .env.local     реальный токен и URL (локально, не в git)
```

## Ограничения

- нужен постоянно запущенный процесс (или переписать на Cloudflare Workers / VPS + pm2);
- приёмник не проверяет подлинность запроса — для теста достаточно, в продакшене добавить секрет;
- дубликаты не склеиваются: каждый присланный адрес — новая строка (по условию задания);
- токен был передан в чат, поэтому при желании его стоит перевыпустить: `@BotFather` → `/revoke`.
