import nodemailer from 'nodemailer';
const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!,
  );
export const recoveryMailReady = () => !!process.env.EMAIL_FROM && !!process.env.EMAIL_PASS;
export function recoverySiteOrigin(): string {
  const site =
    process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : process.env.NEXT_PUBLIC_SITE_URL || 'https://ren-dog-wiki.vercel.app';
  const url = new URL(site);
  if (
    url.username ||
    url.password ||
    (url.protocol !== 'https:' &&
      !(process.env.NODE_ENV !== 'production' && ['localhost', '127.0.0.1'].includes(url.hostname)))
  )
    throw new Error('Invalid site origin');
  return url.origin;
}
export async function sendAccountRecoveryMail(
  email: string,
  data: { kind: 'username'; usernames: string[] } | { kind: 'password'; token: string },
) {
  if (!recoveryMailReady()) throw new Error('Recovery mail is not configured');
  const transport = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: process.env.EMAIL_FROM, pass: process.env.EMAIL_PASS },
    connectionTimeout: 8000,
    socketTimeout: 12000,
  });
  const subject =
    data.kind === 'username' ? 'RenDog Wiki 아이디 찾기' : 'RenDog Wiki 비밀번호 재설정';
  const url =
    data.kind === 'password' ? `${recoverySiteOrigin()}/account/reset#token=${data.token}` : '';
  const text =
    data.kind === 'username'
      ? `렌독위키 가입 아이디: ${data.usernames.join(', ')}`
      : `아래 링크에서 비밀번호를 재설정해주세요. 링크는 20분 동안 한 번만 사용할 수 있습니다.\n${url}\n요청하지 않았다면 이 메일을 무시하셔도 됩니다.`;
  const content =
    data.kind === 'username'
      ? `<p>가입하신 아이디입니다.</p><p style="font-size:20px;font-weight:800">${data.usernames.map(escape).join(', ')}</p>`
      : `<p>아래 버튼을 눌러 비밀번호를 새로 설정해주세요.</p><p>링크는 <strong>20분 동안 한 번만</strong> 사용할 수 있습니다.</p><a href="${escape(url)}" style="display:inline-block;padding:13px 20px;background:#39874b;color:#fff;border-radius:10px;text-decoration:none;font-weight:700">비밀번호 재설정</a><p style="font-size:12px;color:#69766c">요청하지 않았다면 이 메일을 무시하셔도 됩니다.</p>`;
  await transport.sendMail({
    from: `"RenDog Wiki" <${process.env.EMAIL_FROM}>`,
    to: email,
    subject,
    text,
    html: `<div style="max-width:520px;padding:28px;font-family:Arial,sans-serif;line-height:1.8;color:#243c2b;border:1px solid #d5e5d3;border-radius:18px"><p style="color:#43844a;font-size:12px;font-weight:800;letter-spacing:2px">RDWIKI ACCOUNT</p><h2>${subject}</h2>${content}</div>`,
  });
}
