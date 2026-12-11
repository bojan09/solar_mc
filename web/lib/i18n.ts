// Macedonian is the default language (as in the prototype); English is a per-device choice stored in a cookie.
import { cookies } from 'next/headers';

const mk = {
  brandTag: 'Одржување на соларни централи',
  landTitle: 'Одржување на соларни централи, на едно место',
  landLead: 'Централи, опрема, дефекти, работни налози и залихи – за сопственикот, техничарите и набљудувачите.',
  signIn: 'Најава', signOut: 'Одјава', tryDemo: 'Пробај го демото', demoNote: 'Демото работи без сметка, со измислени податоци.',
  signInTitle: 'Најава во SolarOps', signInLead: 'Со Google или со е-пошта. Нова сметка се отвора автоматски при првата најава.',
  google: 'Продолжи со Google', or: 'или', email: 'Е-пошта', sendLink: 'Испрати линк за најава',
  linkSent: 'Испративме линк за најава на {email}. Отворете ја е-поштата на овој уред. Ако добиете код, внесете го подолу.',
  code: 'Код од е-поштата', verify: 'Потврди', backToStart: 'Назад',
  errGeneric: 'Нешто не успеа. Обидете се повторно.', errEmail: 'Внесете важечка адреса за е-пошта.', errCode: 'Кодот не е точен или е истечен.',
  errRate: 'Премногу обиди. Почекајте малку и обидете се повторно.', errEmailSend: 'Е-поштата не може да се испрати. Ако сте администратор: поставете SMTP (Resend) во Supabase.',
  notConfigured: 'Апликацијата не е поврзана со Supabase (недостасуваат NEXT_PUBLIC_SUPABASE_URL и клучот).',
  myCompanies: 'Мои компании', noCompanyTitle: 'Добредојдовте во SolarOps', noCompanyLead: 'Отворете ја вашата компанија или придружете се на постоечка со линкот или QR кодот што ви го испрати сопственикот.',
  createCompany: 'Отвори компанија', companyName: 'Име на компанијата', create: 'Отвори', youBecomeOwner: 'Вие ќе бидете сопственик и ќе ги поканите вработените.',
  haveInvite: 'Имате покана?', inviteCode: 'Залепете го линкот или кодот од поканата', join: 'Придружи се',
  pendingTitle: 'Чека одобрување', pendingLead: 'Барањето за {org} е испратено. Сопственикот треба да ве одобри; потоа ќе ја гледате компанијата тука.',
  open: 'Отвори', role: 'Улога', roles: { owner: 'Сопственик', technician: 'Техничар', viewer: 'Набљудувач' },
  statuses: { pending: 'Чека одобрување', active: 'Активен', removed: 'Отстранет' },
  companyHome: 'Почетна', team: 'Тим и покани', switchCompany: 'Промени компанија',
  phase2: 'Централите, опремата, дефектите и налозите доаѓаат во следната фаза. Засега: тим, покани и одобрувања.',
  members: 'Членови', waitingApproval: 'Чекаат одобрување', approve: 'Одобри', reject: 'Одбиј', remove: 'Отстрани', makeRole: 'Улога',
  noPending: 'Нема барања што чекаат.', you: 'вие', joined: 'Придружен', viaLink: 'преку QR/линк', viaEmail: 'преку е-пошта', viaCreated: 'основач',
  invites: 'Покани', newLink: 'Нов QR / линк за придружување', newLinkLead: 'Покажете го QR кодот на вработените или испратете им го линкот. Кој ќе се придружи, чека ваше одобрување.',
  newEmail: 'Покана по е-пошта', newEmailLead: 'Важи само за таа адреса и еднаш. Без одобрување.', days: 'Важи (денови)', maxUses: 'Најмногу користења (празно = без ограничување)',
  createLink: 'Создај QR', createEmailInvite: 'Создај покана', revoke: 'Откажи', revoked: 'Откажана', expired: 'Истечена', used: 'Искористена',
  activeInvites: 'Активни покани', noInvites: 'Нема активни покани.', copy: 'Копирај линк', copied: 'Копирано',
  linkOnce: 'Линкот се прикажува само сега. Зачувајте го или покажете го QR кодот.',
  emailNotSent: 'Е-поштата сè уште не се праќа автоматски (Resend не е поставен). Испратете му го линкот на вработениот.',
  expires: 'Истекува', uses: 'Користења', forEmail: 'За',
  joinTitle: 'Покана за SolarOps', joinLead: 'Прифатете ја поканата за да се придружите на компанијата.', accept: 'Прифати ја поканата',
  joinActive: 'Се придруживте на {org}.', joinPending: 'Барањето за {org} е испратено. Сопственикот треба да ве одобри.',
  errInvite: { invitation_invalid: 'Поканата не е важечка или е откажана.', invitation_expired: 'Поканата е истечена. Побарајте нова.', invitation_used: 'Поканата е веќе искористена.', invitation_other_email: 'Оваа покана е за друга е-пошта. Најавете се со адресата на која е испратена.', forbidden: 'Немате дозвола за ова.', last_owner: 'Компанијата мора да има барем еден сопственик.' } as Record<string, string>,
  language: 'English',
};
export type Dict = typeof mk;

const en: Dict = {
  brandTag: 'Solar plant maintenance',
  landTitle: 'Solar plant maintenance, in one place',
  landLead: 'Plants, equipment, faults, work orders and stock – for the owner, technicians and viewers.',
  signIn: 'Sign in', signOut: 'Sign out', tryDemo: 'Try the demo', demoNote: 'The demo runs without an account, on made-up data.',
  signInTitle: 'Sign in to SolarOps', signInLead: 'With Google or email. A new account is created on the first sign-in.',
  google: 'Continue with Google', or: 'or', email: 'Email', sendLink: 'Send sign-in link',
  linkSent: 'We sent a sign-in link to {email}. Open the email on this device. If you received a code, enter it below.',
  code: 'Code from the email', verify: 'Confirm', backToStart: 'Back',
  errGeneric: 'Something went wrong. Please try again.', errEmail: 'Enter a valid email address.', errCode: 'The code is wrong or has expired.',
  errRate: 'Too many attempts. Wait a little and try again.', errEmailSend: 'The email could not be sent. Administrators: set up SMTP (Resend) in Supabase.',
  notConfigured: 'The app is not connected to Supabase (NEXT_PUBLIC_SUPABASE_URL and the key are missing).',
  myCompanies: 'My companies', noCompanyTitle: 'Welcome to SolarOps', noCompanyLead: 'Open your company, or join an existing one with the link or QR code the owner sent you.',
  createCompany: 'Open a company', companyName: 'Company name', create: 'Open', youBecomeOwner: 'You will be the Owner and invite your staff.',
  haveInvite: 'Have an invitation?', inviteCode: 'Paste the invitation link or code', join: 'Join',
  pendingTitle: 'Waiting for approval', pendingLead: 'Your request to join {org} was sent. The owner needs to approve you; then the company appears here.',
  open: 'Open', role: 'Role', roles: { owner: 'Owner', technician: 'Technician', viewer: 'Viewer' },
  statuses: { pending: 'Waiting for approval', active: 'Active', removed: 'Removed' },
  companyHome: 'Home', team: 'Team and invitations', switchCompany: 'Switch company',
  phase2: 'Plants, equipment, faults and work orders come in the next phase. For now: team, invitations and approvals.',
  members: 'Members', waitingApproval: 'Waiting for approval', approve: 'Approve', reject: 'Reject', remove: 'Remove', makeRole: 'Role',
  noPending: 'No requests waiting.', you: 'you', joined: 'Joined', viaLink: 'via QR/link', viaEmail: 'via email', viaCreated: 'founder',
  invites: 'Invitations', newLink: 'New QR / join link', newLinkLead: 'Show the QR code to your staff or send them the link. Whoever joins waits for your approval.',
  newEmail: 'Email invitation', newEmailLead: 'Valid only for that address, once. No approval needed.', days: 'Valid for (days)', maxUses: 'Maximum uses (empty = no limit)',
  createLink: 'Create QR', createEmailInvite: 'Create invitation', revoke: 'Cancel', revoked: 'Cancelled', expired: 'Expired', used: 'Used',
  activeInvites: 'Active invitations', noInvites: 'No active invitations.', copy: 'Copy link', copied: 'Copied',
  linkOnce: 'The link is shown only now. Save it or show the QR code.',
  emailNotSent: 'Emails are not sent automatically yet (Resend is not set up). Send the link to the person.',
  expires: 'Expires', uses: 'Uses', forEmail: 'For',
  joinTitle: 'SolarOps invitation', joinLead: 'Accept the invitation to join the company.', accept: 'Accept invitation',
  joinActive: 'You joined {org}.', joinPending: 'Your request to join {org} was sent. The owner needs to approve you.',
  errInvite: { invitation_invalid: 'The invitation is not valid or was cancelled.', invitation_expired: 'The invitation has expired. Ask for a new one.', invitation_used: 'The invitation was already used.', invitation_other_email: 'This invitation is for another email. Sign in with the address it was sent to.', forbidden: 'You are not allowed to do this.', last_owner: 'A company needs at least one Owner.' },
  language: 'Македонски',
};

export type Lang = 'mk' | 'en';
export async function getLang(): Promise<Lang> {
  const c = (await cookies()).get('lang')?.value;
  return c === 'en' ? 'en' : 'mk';
}
export async function getDict(): Promise<{ t: Dict; lang: Lang }> {
  const lang = await getLang();
  return { t: lang === 'en' ? en : mk, lang };
}
export const fill = (s: string, vars: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
