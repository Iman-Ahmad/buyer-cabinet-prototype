"use strict";

/* ---------- Конфигурация: этапы и демо-состояния ---------- */

// Этапы обработки заявки (оплата показана отдельно, бейджем)
var STEPS = [
  { title: "Принята",            hint: "Заявка получена" },
  { title: "Подбор товаров",     hint: "Подбираем у поставщиков" },
  { title: "Предложение готово", hint: "Проверьте цены и сроки" },
  { title: "Отгрузка",           hint: "Собираем и отправляем" },
  { title: "Выполнена",          hint: "Заказ получен" }
];

// step  — индекс текущего этапа
// quote — какие позиции имеют предложение: none | partial (только status "matched") | all
// paid  — оплачен ли счёт; invoice — доступен ли счёт; action — нужно ли действие покупателя
var STATES = {
  received: { label: "Принята", step: 0, quote: "none", paid: false, invoice: false, action: false,
    text: "Мы получили заявку и скоро начнём подбор. Ничего делать не нужно." },
  sourcing: { label: "Подбор (9 из 10)", step: 1, quote: "partial", paid: false, invoice: true, action: false,
    text: "Подобрано 9 из 10 позиций. Одну позицию мы ещё ищем — ничего делать не нужно, сообщим, когда она будет готова. Счёт включает только подобранные позиции и может измениться." },
  ready:    { label: "Предложение готово", step: 2, quote: "all", paid: false, invoice: true, action: true,
    text: "Все позиции подобраны. Проверьте цены и сроки и оплатите счёт, чтобы мы начали отгрузку." },
  shipping: { label: "Отгрузка", step: 3, quote: "all", paid: true, invoice: true, action: false,
    text: "Оплата получена, товары собираются к отправке. Сроки отсчитываются от даты оплаты." }
};

// Демо-предложение для позиции 10 (в учебных данных его нет).
// Используется только в состояниях «Предложение готово» и «Отгрузка».
var DEMO_PENDING_OFFER = {
  supplierName: "Тройник ПВХ для наружной канализации DN160/110, 45°",
  supplierSku: "DEMO-010",
  unitPriceKopecks: 124000,
  shippingEta: "5-7 рабочих дней после оплаты"
};

/* ---------- Вспомогательные функции ---------- */

var order = null;
var currentState = "sourcing";

function $(id) { return document.getElementById(id); }

function esc(s) {
  return String(s).replace(/[&<>"]/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
  });
}

// Копейки → «131 786 ₽» (с неразрывным пробелом перед знаком рубля)
function formatRub(kopecks) {
  var text = (kopecks / 100).toLocaleString("ru-RU", {
    minimumFractionDigits: kopecks % 100 ? 2 : 0,
    maximumFractionDigits: 2
  });
  return text + "\u00a0₽";
}

function formatEta(eta) {
  return eta.replace(/(\d)-(\d)/, "$1–$2");
}

// Возвращает позицию с предложением или null, если предложения нет
function getOffer(item, quote) {
  if (quote === "none") return null;
  if (item.status === "matched") return item;
  if (quote === "all") return Object.assign({}, item, DEMO_PENDING_OFFER);
  return null;
}

/* ---------- Отрисовка ---------- */

function renderItem(item, offer) {
  var head = '<span class="n">' + item.id + '</span>';
  var client = '<div class="cl">Вы заказали: ' + esc(item.clientName) + '</div>';
  if (!offer) {
    return '<div class="item pend">' + head + '<div>' + client +
      '<div class="sp">Подбираем товар</div>' +
      '<div class="sku">' + item.quantity + '\u00a0' + esc(item.unit) + '</div></div>' +
      '<div class="pr"><strong><span class="b warn">Ожидает подбора</span></strong>' +
      '<div class="sub">Цены и срока пока нет, в итог позиция не входит</div></div></div>';
  }
  var line = offer.unitPriceKopecks * offer.quantity;
  return '<div class="item">' + head + '<div>' + client +
    '<div class="sp">' + esc(offer.supplierName) + '</div>' +
    '<div class="sku">Артикул ' + esc(offer.supplierSku) + '</div></div>' +
    '<div class="pr"><strong>' + formatRub(line) + '</strong>' +
    '<span class="sub">' + offer.quantity + '\u00a0' + esc(offer.unit) + ' × ' + formatRub(offer.unitPriceKopecks) + '</span>' +
    '<div class="sub">Отгрузка: ' + esc(formatEta(offer.shippingEta)) + '</div></div></div>';
}

function render() {
  var S = STATES[currentState];
  var sum = 0, quoted = 0, html = "";

  order.items.forEach(function (item) {
    var offer = getOffer(item, S.quote);
    if (offer) { quoted++; sum += offer.unitPriceKopecks * offer.quantity; }
    html += renderItem(item, offer);
  });
  var total = order.items.length;
  var complete = quoted === total;

  $("items").innerHTML = html;
  $("total").textContent = quoted ? formatRub(sum) : "—";
  $("total-label").textContent = !quoted ? "Итог появится после подбора"
    : complete ? "Итого по заявке" : "Итого по подобранным позициям (" + quoted + " из " + total + ")";
  $("total-note").textContent = !quoted ? ""
    : complete ? "Все позиции подобраны, цены окончательные."
    : "Итог предварительный: после подбора оставшихся позиций он увеличится.";

  $("badges").innerHTML =
    '<span class="b">' + STEPS[S.step].title + '</span>' +
    '<span class="b ' + (S.paid ? "ok" : "gray") + '">' + (S.paid ? "Оплачено" : "Не оплачено") + '</span>' +
    '<span class="b gray">Подобрано ' + quoted + ' из ' + total + '</span>';

  $("steps").innerHTML = STEPS.map(function (s, i) {
    var cls = i < S.step ? "done" : i === S.step ? "cur" : "";
    return '<li class="' + cls + '"' + (i === S.step ? ' aria-current="step"' : "") + '>' +
      (i < S.step ? "✓ " : "") + s.title + '<small>' + s.hint + '</small></li>';
  }).join("");

  $("now").className = "now" + (S.action ? " act" : "");
  $("now").innerHTML = "<strong>" + (S.action ? "Нужно ваше действие. " : "Сейчас: ") + "</strong>" + esc(S.text);

  renderInvoice(S, complete);

  document.querySelectorAll("#demo button").forEach(function (b) {
    b.setAttribute("aria-pressed", b.dataset.state === currentState);
  });
}

function renderInvoice(S, complete) {
  var btn = $("invoice-btn");
  btn.setAttribute("aria-disabled", S.invoice ? "false" : "true");
  if (S.invoice) {
    // В order.json путь начинается с «/». Убираем его, чтобы работало и на адресе /<repo>/ (GitHub Pages)
    btn.setAttribute("href", order.invoice.url.replace(/^\//, ""));
    btn.setAttribute("download", order.invoice.filename);
  } else {
    btn.removeAttribute("href");
    btn.removeAttribute("download");
  }
  $("invoice-note").textContent = !S.invoice ? "Счёт появится после подбора"
    : complete ? "Счёт " + order.invoice.number
    : "Счёт " + order.invoice.number + " — только на подобранные позиции";
}

function renderStatic() {
  document.title = "Заявка №" + order.number + " — кабинет покупателя";
  $("order-number").textContent = "№ " + order.number;
  var p = order.payer;
  $("payer").innerHTML =
    "<dt>Организация</dt><dd>" + esc(p.name) + "</dd>" +
    "<dt>ИНН / КПП</dt><dd>" + esc(p.inn) + " / " + esc(p.kpp) + "</dd>" +
    "<dt>Адрес</dt><dd>" + esc(p.address) + "</dd>" +
    "<dt>E-mail</dt><dd>" + esc(p.email) + "</dd>";
  $("payer-note").textContent = p.note;
}

function renderDemoSwitcher() {
  Object.keys(STATES).forEach(function (key) {
    var b = document.createElement("button");
    b.textContent = STATES[key].label;
    b.dataset.state = key;
    b.addEventListener("click", function () { currentState = key; render(); });
    $("demo").appendChild(b);
  });
}

/* ---------- Запуск ---------- */

fetch("data/order.json")
  .then(function (r) {
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  })
  .then(function (data) {
    order = data;
    renderStatic();
    renderDemoSwitcher();
    render();
  })
  .catch(function (err) {
    var box = $("error");
    box.hidden = false;
    box.textContent = "Не удалось загрузить данные заявки (" + err.message +
      "). Если вы открыли index.html двойным кликом, запустите локальный сервер: python3 -m http.server 8000.";
  });
