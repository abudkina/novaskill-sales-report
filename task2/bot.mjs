#!/usr/bin/env node
/**
 * Задача №2 — Telegram-бот, который складывает присланные email в Google-таблицу.
 *
 * Без зависимостей: Node 18+ (встроенный fetch), long polling Telegram Bot API.
 *
 * Переменные окружения:
 *   TELEGRAM_BOT_TOKEN  — токен от @BotFather (обязательно)
 *   SHEETS_WEBHOOK_URL  — URL веб-приложения Google Apps Script (обязательно)
 *   SHEET_NAME          — имя листа, по умолчанию «Задача 2»
 *
 * Запуск:
 *   $env:TELEGRAM_BOT_TOKEN="123:ABC"; $env:SHEETS_WEBHOOK_URL="https://script.google.com/.../exec"; node bot.mjs
 */

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const WEBHOOK = process.env.SHEETS_WEBHOOK_URL;
const SHEET_NAME = process.env.SHEET_NAME || 'Задача 2';

if (!TOKEN || !WEBHOOK) {
  console.error('Нужны переменные окружения TELEGRAM_BOT_TOKEN и SHEETS_WEBHOOK_URL.');
  process.exit(1);
}

const API = `https://api.telegram.org/bot${TOKEN}`;
const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;

let offset = 0;
let running = true;

async function api(method, payload) {
  const res = await fetch(`${API}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload || {})
  });
  const data = await res.json().catch(() => ({}));
  if (!data.ok) throw new Error(`${method}: ${data.description || res.status}`);
  return data.result;
}

async function reply(chatId, text) {
  try {
    await api('sendMessage', { chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true });
  } catch (err) {
    console.error('sendMessage:', err.message);
  }
}

async function saveToSheet(row) {
  const res = await fetch(WEBHOOK, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(row),
    redirect: 'follow'
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`Sheets webhook ${res.status}: ${body.slice(0, 200)}`);
  let parsed = null;
  try { parsed = JSON.parse(body); } catch (e) { /* Apps Script иногда отвечает текстом */ }
  if (parsed && parsed.ok === false) throw new Error(`Sheets: ${parsed.error}`);
  return parsed || { ok: true };
}

function extractEmails(text) {
  const found = String(text || '').match(EMAIL_RE) || [];
  return [...new Set(found.map((e) => e.toLowerCase()))];
}

async function handleMessage(msg) {
  const chatId = msg.chat && msg.chat.id;
  const text = msg.text || msg.caption || '';
  if (!chatId) return;

  if (/^\/start\b/.test(text)) {
    await reply(chatId,
      'Привет! Пришлите любой email — я запишу его в Google-таблицу, лист «' + SHEET_NAME + '».\n' +
      'Можно отправлять по одному или несколько адресов в одном сообщении.');
    return;
  }

  const emails = extractEmails(text);
  if (!emails.length) {
    await reply(chatId, 'Не нашёл email в сообщении. Пришлите адрес вида name@example.com.');
    return;
  }

  const sender = [msg.from && msg.from.first_name, msg.from && msg.from.last_name]
    .filter(Boolean).join(' ') || (msg.from && msg.from.username) || 'неизвестно';

  const saved = [];
  const failed = [];
  for (const email of emails) {
    try {
      await saveToSheet({
        email,
        sheet: SHEET_NAME,
        sender,
        username: (msg.from && msg.from.username) || '',
        chatId,
        messageText: text.slice(0, 500),
        sentAt: new Date((msg.date || Date.now() / 1000) * 1000).toISOString()
      });
      saved.push(email);
    } catch (err) {
      console.error('save', email, err.message);
      failed.push(email);
    }
  }

  if (saved.length) {
    await reply(chatId, '✅ Записал в таблицу: ' + saved.map((e) => `<code>${e}</code>`).join(', '));
  }
  if (failed.length) {
    await reply(chatId, '⚠️ Не смог записать: ' + failed.map((e) => `<code>${e}</code>`).join(', ') +
      '\nПроверьте, что веб-приложение Apps Script развёрнуто с доступом «Все».');
  }
}

async function poll() {
  while (running) {
    try {
      const updates = await api('getUpdates', { offset, timeout: 30, allowed_updates: ['message'] });
      for (const update of updates) {
        offset = update.update_id + 1;
        if (update.message) await handleMessage(update.message);
      }
    } catch (err) {
      console.error('poll:', err.message);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

async function main() {
  const me = await api('getMe');
  console.log(`Бот @${me.username} запущен. Лист: «${SHEET_NAME}». Остановка — Ctrl+C.`);
  process.on('SIGINT', () => { running = false; console.log('\nОстановлен.'); process.exit(0); });
  await poll();
}

main().catch((err) => {
  console.error('Фатальная ошибка:', err.message);
  process.exit(1);
});
