/**
 * Задача №2 — приёмник писем (адресов) от Telegram-бота в Google-таблицу.
 *
 * Как развернуть:
 *  1. Откройте нужную Google-таблицу → Расширения → Apps Script.
 *  2. Вставьте этот код в файл Code.gs, сохраните.
 *  3. Развернуть → Новое развёртывание → тип «Веб-приложение».
 *     «Запуск от имени»: вы. «У кого есть доступ»: Все.
 *  4. Скопируйте URL, который заканчивается на /exec, — это SHEETS_WEBHOOK_URL для бота.
 *  5. При желании выполните функцию setup() — она создаст лист и заголовки.
 */

const SHEET_NAME = 'Задача 2';
const SPREADSHEET_ID = ''; // пусто = таблица, к которой привязан скрипт

function getSheet_() {
  const ss = SPREADSHEET_ID
    ? SpreadsheetApp.openById(SPREADSHEET_ID)
    : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Таблица не найдена: укажите SPREADSHEET_ID или привяжите скрипт к таблице');

  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    setupSheet_(sheet);
  } else if (sheet.getLastRow() === 0) {
    setupSheet_(sheet);
  }
  return sheet;
}

function setupSheet_(sheet) {
  const headers = ['Дата записи', 'Email', 'Отправитель', 'Username', 'Chat ID', 'Текст сообщения', 'Отправлено'];
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
  sheet.setFrozenRows(1);
  sheet.setColumnWidth(1, 150);
  sheet.setColumnWidth(2, 240);
  sheet.setColumnWidth(6, 320);
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return json_({ ok: true, sheet: SHEET_NAME });
}

function doPost(e) {
  try {
    const raw = e && e.postData ? e.postData.contents : '';
    const data = raw ? JSON.parse(raw) : {};
    const email = String(data.email || '').trim().toLowerCase();

    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) {
      return json_({ ok: false, error: 'Некорректный email: "' + email + '"' });
    }

    const sheet = getSheet_();
    sheet.appendRow([
      new Date(),
      email,
      String(data.sender || ''),
      String(data.username || ''),
      String(data.chatId || ''),
      String(data.messageText || '').slice(0, 500),
      String(data.sentAt || '')
    ]);

    const row = sheet.getLastRow();
    /* текст письма может содержать несколько адресов — помечаем их в одной строке */
    const all = String(data.messageText || '').match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) || [];
    if (all.length > 1) {
      sheet.getRange(row, 2).setValue(email).setNote('В сообщении ещё: ' + all.join(', '));
    }

    return json_({ ok: true, row: row, email: email });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

/** Разовая настройка: создаёт лист «Задача 2» с заголовками. */
function setup() {
  getSheet_();
}
