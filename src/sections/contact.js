import { LEAD_MESSAGES } from '../../shared/messages.js';
import { isMobileNumber, normalizePhone } from '../../shared/phone.js';
import { SITE, SPACES } from '../content.js';
import { createId, postJson } from '../lib/api.js';
import { $, $$ } from '../lib/dom.js';
import { prefersReducedMotion } from '../lib/media.js';
import { gsap } from '../lib/motion.js';
import { escapeHtml } from '../../shared/escape-html.js';
import { chatLink } from '../../shared/page/chat-links.js';

const form = $('#form');
const note = $('#formNote');
const typeSelect = $('#fType');
const messageField = $('#msg');
const estimateChip = $('#estChip');
const submitButton = $('button[type="submit"]', form);

let attachedEstimate = null;
let lastAttempt = { content: '', requestId: '' };

/* ---------- used by the other sections ---------- */

export const setProjectType = (name) => {
  typeSelect.value = name;
};

export const addToMessage = (text) => {
  messageField.value = [messageField.value, text].filter(Boolean).join('\n');
};

/** Shows the calculator's result above the submit button and sends it along with the request. */
export function attachEstimate({ summary, details }) {
  attachedEstimate = details;
  estimateChip.hidden = false;
  estimateChip.innerHTML = `${summary} <button type="button" aria-label="حذف برآورد">✕</button>`;
}

/* ---------- submit ---------- */

function readLead() {
  const { name, phone, area, when, trap } = form.elements;
  return {
    name: name.value.trim(),
    phone: normalizePhone(phone.value),
    projectType: typeSelect.value,
    area: area.value.trim(),
    preferredTime: when.value,
    message: messageField.value.trim(),
    estimate: attachedEstimate,
    trap: trap.value,
  };
}

/** Same shape as the server's answer: [{ field, message }]. */
function findProblems({ name, phone }) {
  const problems = [];
  if (!name) problems.push({ field: 'name', message: LEAD_MESSAGES.name });
  if (!isMobileNumber(phone)) problems.push({ field: 'phone', message: LEAD_MESSAGES.phone });
  return problems;
}

/** Trying again with the same content keeps the id, so the server stores the request only once. */
function requestIdFor(lead) {
  const content = JSON.stringify(lead);
  if (content !== lastAttempt.content) lastAttempt = { content, requestId: createId() };
  return lastAttempt.requestId;
}

const phoneLink = () =>
  `<a href="tel:${escapeHtml(SITE.phone)}" dir="ltr">${escapeHtml(SITE.phoneText)}</a>`;

/** `chats` are links to the bots that know this request; empty while no bot answers. */
function nextStepTemplate(chats) {
  if (!chats.length) {
    return `<p class="muted">اگر عجله دارید، تماس بگیرید: ${phoneLink()}</p>`;
  }
  return `
    <p class="muted">تا آن موقع، ربات ما به سؤال‌هایتان درباره قیمت، جنس و زمان ساخت جواب می‌دهد و وضعیت درخواست را هم نشان می‌دهد.</p>
    <p class="chat-btns">${chats
      .map((chat, i) => chatLink(chat, 'ادامه در', `btn ${i ? 'btn-line' : 'btn-gold'}`))
      .join('')}</p>`;
}

const successTemplate = (lead, trackingCode, chats) => `
  <div class="done" tabindex="-1">
    <div class="ok">✓</div>
    <h3>${escapeHtml(lead.name)} عزیز، درخواست شما ثبت شد</h3>
    <p class="done-code">کد پیگیری: <b dir="ltr">${escapeHtml(trackingCode)}</b></p>
    <p class="muted">برای هماهنگی زمان بازدید، ${lead.preferredTime} با شماره <span dir="ltr">${lead.phone}</span> تماس می‌گیریم.</p>
    ${nextStepTemplate(chats)}
  </div>`;

function showProblems(problems) {
  const fields = problems.map(({ field }) => form.elements[field]).filter(Boolean);
  fields.forEach((field) => field.classList.add('bad'));
  fields[0]?.focus();
  note.textContent = problems[0].message;
}

function showFailure(error) {
  if (error.details.length) {
    showProblems(error.details);
    return;
  }
  note.innerHTML = `${escapeHtml(error.message)} دوباره امتحان کنید یا تماس بگیرید: ${phoneLink()}`;
}

function showSuccess(lead, { trackingCode, chats }) {
  form.innerHTML = successTemplate(lead, trackingCode, chats);
  $('.done', form).focus();
  if (!prefersReducedMotion) {
    gsap.from('.done > *', { y: 20, autoAlpha: 0, stagger: 0.08, duration: 0.7 });
  }
}

function setSending(sending) {
  submitButton.disabled = sending;
  form.setAttribute('aria-busy', sending);
  if (sending) note.textContent = 'در حال ثبت…';
}

async function handleSubmit(event) {
  event.preventDefault();
  if (submitButton.disabled) return;
  $$('.bad', form).forEach((field) => field.classList.remove('bad'));

  const lead = readLead();
  const problems = findProblems(lead);
  if (problems.length) {
    showProblems(problems);
    return;
  }

  setSending(true);
  try {
    showSuccess(lead, await postJson('/leads', { ...lead, requestId: requestIdFor(lead) }));
  } catch (error) {
    setSending(false);
    showFailure(error);
  }
}

export function initContact() {
  typeSelect.innerHTML = SPACES.map(({ name }) => `<option>${escapeHtml(name)}</option>`).join('');
  estimateChip.addEventListener('click', (event) => {
    if (!event.target.closest('button')) return;
    attachedEstimate = null;
    estimateChip.hidden = true;
  });
  form.addEventListener('submit', handleSubmit);
}
