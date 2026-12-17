import { getDefaultFrom, getResend, jsonError, unwrap } from '../../../lib/resend';

const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;

function stripHtml(html: string) {
  return html
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>|<\/(p|div|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Sends one email to exactly one recipient.
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const to = String(body.to || '').trim();
    const subject = String(body.subject || '').trim();
    const from = String(body.from || '').trim() || getDefaultFrom();
    const replyTo = String(body.replyTo || '').trim();
    const mode = body.mode === 'html' ? 'html' : 'text';
    const content = String(body.content || '');

    if (!EMAIL.test(to)) {
      return Response.json(
        { error: 'Enter exactly one valid recipient email address.' },
        { status: 400 },
      );
    }
    if (!subject) {
      return Response.json({ error: 'A subject is required.' }, { status: 400 });
    }
    if (!content.trim()) {
      return Response.json({ error: 'The message is empty.' }, { status: 400 });
    }
    if (!from) {
      return Response.json(
        { error: 'A from address is required. Set RESEND_FROM_EMAIL or fill in From.' },
        { status: 400 },
      );
    }
    if (mode === 'html' && /\{\{\s*[A-Za-z0-9_]+\s*\}\}/.test(content)) {
      return Response.json(
        { error: 'The HTML still contains unfilled {{placeholders}}. Fill them in first.' },
        { status: 400 },
      );
    }

    const html =
      mode === 'html'
        ? content
        : `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;white-space:pre-wrap">${escapeHtml(content)}</div>`;
    const text = mode === 'html' ? stripHtml(content) : content;

    const data = unwrap(
      await getResend().emails.send({
        from,
        to: [to],
        subject,
        html,
        text,
        replyTo: replyTo || undefined,
      }),
    );

    return Response.json({ data });
  } catch (error) {
    return jsonError(error);
  }
}
