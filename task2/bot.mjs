#!/usr/bin/env node
/**
 * Задача №2 — Telegram-бот, который складывает присланные email в Google-таблицу.
 * Без зависимостей: Node 18+ (встроенный fetch), long polling Telegram Bot API.
 *
 * Режимы сохранения:
 *   1) SHEETS_WEBHOOK_URL задан → строка уходит в Google-таблицу (Apps Script, лист «Задача 2»);
 *   2) URL не задан           → демо-режим: пишем в task2/emails.csv, чтобы бота можно было
 *                               проверить до развёртывания Apps Script.
 *
 * Настройки берутся из переменных окружения или из task2/.env.local:
 *   TELEGRAM_BOT_TOKEN=123:ABC
 *   SHEETS_WEBHOOK_URL=https://script.google.com/macros/s/.../exec
 *   SHEET_NAME=Задача 2
 *
 * Запуск:  node bot.mjs             (сам подхватит .env.local)
 *          node bot.mjs --self-test  (проверка конвейера без Telegram)
 */
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CSV_FILE = path.join(HERE, 'emails.csv');

function loadEnvFile() {
  const file = path.join(HERE, '.env.local');
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

loadEnvFile();

const TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const WEBHOOK = process.env.SHEETS_WEBHOOK_URL || '';
const SHEET_NAME = process.env.SHEET_NAME || 'Задача 2';
const MODE = WEBHOOK ? 'sheets' : 'demo';
const API = TOKEN ? 'https://api.telegram.org/bot' + TOKEN : '';
const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;

let offset = 0;
let running = true;
let savedCount = 0;
const SIM = process.argv.includes('--simulate');

/* ---------------- сохранение ---------------- */

function saveToCsv(row) {
  if (!existsSync(CSV_FILE)) {
    writeFileSync(CSV_FILE,
      '\uFEFF"Дата","Email","Отправитель","Username","Chat ID","Текст","Отправлено"\r\n', 'utf8');
  }
  const esc = (v) => '"' + String(v === undefined || v === null ? '' : v).replace(/"/g, '""') + '"';
  const line = [
    new Date().toISOString(), row.email, row.sender, row.username,
    row.chatId, row.messageText, row.sentAt
  ].map(esc).join(',');
  appendFileSync(CSV_FILE, line + '\r\n', 'utf8');
  return { ok: true, mode: 'csv', target: CSV_FILE };
}

async function saveToSheets(row) {
  const res = await fetch(WEBHOOK, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(row),
    redirect: 'follow'
  });
  const body = await res.text();
  if (!res.ok) throw new Error('Apps Script ' + res.status + ': ' + body.slice(0, 180));
  let parsed = null;
  try { parsed = JSON.parse(body); } catch (e) { /* Apps Script иногда отвечает текстом */ }
  if (parsed && parsed.ok === false) throw new Error(parsed.error || 'Apps Script вернул ok:false');
  return { ok: true, mode: 'sheets', row: parsed && parsed.row, target: 'Google Sheets · ' + SHEET_NAME };
}

function saveRow(row) {
  return MODE === 'sheets' ? saveToSheets(row) : Promise.resolve(saveToCsv(row));
}

/* ---------------- Telegram API ---------------- */

async function api(method, payload) {
  const res = await fetch(API + '/' + method, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload || {})
  });
  const data = await res.json().catch(() => ({}));
  if (!data.ok) throw new Error(method + ': ' + (data.description || res.status));
  return data.result;
}

async function reply(chatId, text) {
  if (SIM) {
    console.log('[reply → chat ' + chatId + '] ' + text.replace(/<[^>]+>/g, '').replace(/\n/g, ' | '));
    return;
  }
  try {
    await api('sendMessage', {
      chat_id: chatId,
      text: text,
      parse_mode: 'HTML',
      disable_web_page_preview: true
    });
  } catch (err) {
    console.error('sendMessage:', err.message);
  }
}
/* ---------------- обработка сообщений ---------------- */

function extractEmails(text) {
  const found = String(text || '').match(EMAIL_RE) || [];
  return [...new Set(found.map((e) => e.toLowerCase()))];
}

const MODE_HUMAN = () => MODE === 'sheets'
  ? 'Google Sheets · лист «' + SHEET_NAME + '» ✅'
  : 'демо — пишу в локальный CSV, таблица ещё не подключена';

async function handleMessage(msg) {
  const chatId = msg.chat && msg.chat.id;
  const text = (msg.text || msg.caption || '').trim();
  if (chatId === undefined || chatId === null) return;

  if (/^\/(start|help)\b/i.test(text)) {
    await reply(chatId, [
      'Привет! Я складываю email в Google-таблицу, лист «' + SHEET_NAME + '».',
      '',
      'Пришлите любой адрес — например, name@example.com.',
      'Можно несколько адресов в одном сообщении.',
      '',
      'Режим: ' + MODE_HUMAN()
    ].join('\n'));
    return;
  }

  if (/^\/status\b/i.test(text)) {
    await reply(chatId,
      'Режим: ' + MODE_HUMAN() +
      '\nЗаписей за этот запуск: <b>' + savedCount + '</b>' +
      '\nВаш chat id: <code>' + chatId + '</code>');
    return;
  }

  if (/^\/id\b/i.test(text)) {
    await reply(chatId, 'Ваш chat id: <code>' + chatId + '</code>');
    return;
  }

  const emails = extractEmails(text);
  if (!emails.length) {
    await reply(chatId, 'Не нашёл email в сообщении. Пришлите адрес вида name@example.com.');
    return;
  }

  const sender = [msg.from && msg.from.first_name, msg.from && msg.from.last_name]
    .filter(Boolean).join(' ') || (msg.from && msg.from.username) || 'неизвестно';

  const ok = [];
  const failed = [];
  for (const email of emails) {
    try {
      await saveRow({
        email: email,
        sheet: SHEET_NAME,
        sender: sender,
        username: (msg.from && msg.from.username) || '',
        chatId: chatId,
        messageText: text.slice(0, 500),
        sentAt: new Date((msg.date || Date.now() / 1000) * 1000).toISOString()
      });
      ok.push(email);
      savedCount += 1;
    } catch (err) {
      console.error('save', email, err.message);
      failed.push(email);
    }
  }

  if (ok.length) {
    const where = MODE === 'sheets'
      ? 'в Google-таблицу, лист «' + SHEET_NAME + '»'
      : 'в локальный CSV (демо-режим)';
    let msgText = '✅ Записал ' + where + ':\n' + ok.map((e) => '• <code>' + e + '</code>').join('\n');
    if (MODE !== 'sheets') {
      msgText += '\n\n<i>Чтобы письма шли в Google-таблицу: разверните Apps Script по инструкции ' +
        'task2/README.md, впишите URL в task2/.env.local и перезапустите бота.</i>';
    }
    await reply(chatId, msgText);
  }

  if (failed.length) {
    await reply(chatId, '⚠️ Не смог записать: ' +
      failed.map((e) => '<code>' + e + '</code>').join(', ') +
      '\nПроверьте, что веб-приложение Apps Script развёрнуто с доступом «Все», и что URL из /exec.',
    );
  }
}

/* ---------------- цикл опроса ---------------- */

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
/* ---------------- проверка без Telegram ---------------- */

async function selfTest() {
  console.log('Режим: ' + MODE_HUMAN());
  const sample = extractEmails('Проверка: Test.User@Example.COM и second@mail.ru, дубль test.user@example.com');
  console.log('extractEmails →', sample);
  if (sample.length !== 2) {
    console.error('ОШИБКА: ожидалось 2 уникальных адреса');
    process.exitCode = 1;
  }
  const res = await saveRow({
    email: sample[0],
    sheet: SHEET_NAME,
    sender: 'self-test',
    username: 'selftest',
    chatId: 0,
    messageText: 'self-test: ' + sample.join(', '),
    sentAt: new Date().toISOString()
  });
  console.log('saveRow →', res);
  if (MODE === 'sheets') {
    console.log('Проверьте последнюю строку на листе «' + SHEET_NAME + '».');
  } else {
    console.log('Откройте файл: ' + CSV_FILE);
  }
}

/* ---------------- старт ---------------- */

async function main() {
  if (process.argv.includes('--self-test')) {
    await selfTest();
    return;
  }

  const simIndex = process.argv.indexOf('--simulate');
  if (simIndex !== -1) {
    const text = process.argv[simIndex + 1] || 'test@example.com';
    console.log('Симуляция сообщения: "' + text + '"');
    await handleMessage({
      chat: { id: 0 },
      from: { first_name: 'simulate', username: 'simulate' },
      text: text,
      date: Math.floor(Date.now() / 1000)
    });
    console.log('Готово. Записей за запуск: ' + savedCount);
    return;
  }

  if (!TOKEN) {
    console.error('Нет TELEGRAM_BOT_TOKEN. Создайте task2/.env.local по образцу .env.example.');
    process.exit(1);
  }

  let me;
  try {
    me = await api('getMe');
  } catch (err) {
    console.error('Telegram недоступен: ' + err.message);
    if (!process.env.HTTPS_PROXY) {
      console.error('Если интернет идёт через прокси — запускайте через run-bot.ps1 ' +
        '(он выставляет HTTP(S)_PROXY и флаг --use-env-proxy).');
    }
    process.exit(1);
  }

  console.log('Бот @' + me.username + ' (id ' + me.id + ') запущен.');
  console.log('Лист: «' + SHEET_NAME + '». Режим: ' + MODE_HUMAN());
  if (MODE !== 'sheets') {
    console.log('SHEETS_WEBHOOK_URL не задан → строки пишутся в ' + CSV_FILE);
  }

  process.on('SIGINT', () => {
    running = false;
    console.log('\nОстановлен. Записей за запуск: ' + savedCount);
    process.exit(0);
  });

  await poll();
}

main().catch((err) => {
  console.error('Фатальная ошибка:', err.message);
  process.exit(1);
});


