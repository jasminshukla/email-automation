'use client';

import { DragEvent, FormEvent, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { htmlFromUpload, titleFromHtml } from '../lib/html-zip';
import { PageHeader } from './PageHeader';
import { useToast } from './Toast';

type Mode = 'write' | 'upload';

const PLACEHOLDER = /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g;

function fillPlaceholders(html: string, values: Record<string, string>) {
  return html.replace(PLACEHOLDER, (match, key: string) =>
    values[key] ? values[key] : match,
  );
}

export function SendMailView() {
  const { notify } = useToast();
  const [mode, setMode] = useState<Mode>('write');
  const [to, setTo] = useState('');
  const [from, setFrom] = useState('');
  const [replyTo, setReplyTo] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [html, setHtml] = useState('');
  const [values, setValues] = useState<Record<string, string>>({});
  const [fileName, setFileName] = useState('');
  const [dropping, setDropping] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    api<{ data: { fromEmail: string } }>('/api/settings')
      .then((res) => setFrom((current) => current || res.data.fromEmail))
      .catch(() => undefined);
  }, []);

  const keys = useMemo(
    () => Array.from(new Set(Array.from(html.matchAll(PLACEHOLDER), (m) => m[1]))),
    [html],
  );
  const finalHtml = useMemo(() => fillPlaceholders(html, values), [html, values]);
  const missing = keys.filter((key) => !values[key]?.trim());
  const body = mode === 'write' ? message : finalHtml;

  async function readFile(file: File) {
    try {
      const result = await htmlFromUpload(file);
      setHtml(result);
      setValues({});
      setFileName(file.name);
      setSubject((current) => current || titleFromHtml(result));
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not read that file');
    }
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDropping(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void readFile(file);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (mode === 'upload' && !html) {
      notify('Upload an HTML file first');
      return;
    }
    if (missing.length) {
      notify(`Fill in: ${missing.join(', ')}`);
      return;
    }
    setSending(true);
    try {
      await api('/api/send-mail', {
        method: 'POST',
        body: JSON.stringify({
          to,
          from,
          replyTo,
          subject,
          mode: mode === 'write' ? 'text' : 'html',
          content: body,
        }),
      });
      notify(`Email sent to ${to}`);
      setTo('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not send email');
    } finally {
      setSending(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Send mail"
        description="Send one email to one person. Write it here or upload your own HTML."
      />
      <form className="composer" onSubmit={onSubmit}>
        <div className="field">
          <label htmlFor="mailTo">To</label>
          <input
            id="mailTo"
            type="email"
            required
            value={to}
            onChange={(event) => setTo(event.target.value)}
            placeholder="name@company.com"
          />
          <span className="hint">One recipient only.</span>
        </div>
        <div className="two-col">
          <div className="field">
            <label htmlFor="mailFrom">From</label>
            <input
              id="mailFrom"
              required
              value={from}
              onChange={(event) => setFrom(event.target.value)}
              placeholder="Jasmin <hello@jasminshukla.com>"
            />
          </div>
          <div className="field">
            <label htmlFor="mailReply">Reply-to (optional)</label>
            <input
              id="mailReply"
              type="email"
              value={replyTo}
              onChange={(event) => setReplyTo(event.target.value)}
            />
          </div>
        </div>
        <div className="field">
          <label htmlFor="mailSubject">Subject</label>
          <input
            id="mailSubject"
            required
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
          />
        </div>

        <div className="cards">
          <button
            type="button"
            className={`choice ${mode === 'write' ? 'active' : ''}`}
            onClick={() => setMode('write')}
          >
            <h4>Write mail</h4>
            <p className="hint">Type a plain message</p>
          </button>
          <button
            type="button"
            className={`choice ${mode === 'upload' ? 'active' : ''}`}
            onClick={() => setMode('upload')}
          >
            <h4>Upload HTML</h4>
            <p className="hint">Send a designed .html or .zip email</p>
          </button>
        </div>

        {mode === 'write' ? (
          <div className="field">
            <label htmlFor="mailBody">Message</label>
            <textarea
              id="mailBody"
              rows={12}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Write your message…"
            />
          </div>
        ) : (
          <>
            <label
              className={dropping ? 'file-drop over' : 'file-drop'}
              onDragOver={(event) => {
                event.preventDefault();
                setDropping(true);
              }}
              onDragLeave={() => setDropping(false)}
              onDrop={onDrop}
            >
              <strong>Upload HTML</strong>
              <span className="hint">
                {fileName || 'Drop a .html or .zip file here, or click to choose one.'}
              </span>
              <input
                type="file"
                accept=".zip,.html,.htm,application/zip,text/html"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void readFile(file);
                  event.target.value = '';
                }}
              />
            </label>
            {keys.length ? (
              <div>
                <p className="hint">
                  This HTML has placeholders. Fill each one in before sending.
                </p>
                <div className="two-col">
                  {keys.map((key) => (
                    <div className="field" key={key}>
                      <label htmlFor={`ph-${key}`}>{`{{${key}}}`}</label>
                      <input
                        id={`ph-${key}`}
                        value={values[key] || ''}
                        onChange={(event) =>
                          setValues({ ...values, [key]: event.target.value })
                        }
                      />
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
            {html ? (
              <div className="field">
                <label>Preview</label>
                <iframe
                  title="Email preview"
                  sandbox=""
                  srcDoc={finalHtml}
                  style={{
                    width: '100%',
                    height: 520,
                    border: '1px solid var(--line)',
                    borderRadius: 8,
                    background: '#fff',
                  }}
                />
              </div>
            ) : null}
          </>
        )}

        <div className="actions">
          <button className="btn" disabled={sending || !body.trim()}>
            {sending ? 'Sending…' : 'Send email'}
          </button>
        </div>
      </form>
    </div>
  );
}
