import { CARD_BRAND_NAME } from "@/lib/brand";

const BRAND = CARD_BRAND_NAME;

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export interface EmailContent {
  heading: string;
  paragraphs: string[];
  action?: { url: string; label: string };
  footer?: string;
}

/** Plain-text and simple HTML bodies in English, branded with the company name. */
export function renderEmail(content: EmailContent): { subject: string; text: string; html: string } {
  const footer = content.footer ?? `This message was sent by ${BRAND}.`;
  const text = [
    content.heading,
    "",
    ...content.paragraphs.flatMap((paragraph) => [paragraph, ""]),
    ...(content.action ? [`${content.action.label}: ${content.action.url}`, ""] : []),
    footer,
  ].join("\n");

  const paragraphs = content.paragraphs
    .map((paragraph) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#333333">${escapeHtml(paragraph)}</p>`)
    .join("");
  const action = content.action
    ? `<p style="margin:22px 0"><a href="${escapeHtml(content.action.url)}" style="display:inline-block;background:#8f0015;color:#ffffff;padding:11px 18px;border-radius:6px;text-decoration:none;font-size:15px">${escapeHtml(content.action.label)}</a></p>`
    : "";

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background:#f6f6f7;font-family:Arial,Helvetica,sans-serif">
    <div style="max-width:560px;margin:0 auto;padding:28px 16px">
      <div style="background:#ffffff;border:1px solid #e5e7eb;border-radius:10px;padding:28px">
        <p style="margin:0 0 18px;font-size:13px;letter-spacing:0.14em;text-transform:uppercase;color:#8f0015">${escapeHtml(BRAND)}</p>
        <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#111111">${escapeHtml(content.heading)}</h1>
        ${paragraphs}
        ${action}
        <p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #e5e7eb;font-size:12px;line-height:1.6;color:#5f6673">${escapeHtml(footer)}</p>
      </div>
    </div>
  </body>
</html>`;

  return { subject: content.heading, text, html };
}
