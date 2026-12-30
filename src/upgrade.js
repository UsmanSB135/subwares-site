// One-time content upgrades for sites that already have a database. Nothing here overwrites text you edited:
// pages only receive fields they do not have yet, items are added once, colours change only if still the original ones.
const OLD_THEME = { navy: '#0f172a', teal: '#14b8a6', amber: '#f59e0b' };
const NEW_THEME = { navy: '#12286B', teal: '#1E88D8', amber: '#F5A623' };
const OLD_NAV = 'Home | /\nServices | /services\nProducts | /products\nProjects | /projects\nLearn | /learn\nAbout | /about\nContact | /contact\nGet a quote | /contact | button';
export const NEW_NAV = 'Home | /\nServices | /services\nProducts | /products\nProjects | /projects\nLearn | /learn\nAbout | /about\nContact | /contact\nBook a service | /book | button';

export const LEARN = {
  title: 'Subwares Learning',
  branchLabel: 'A branch of Subwares Solutions',
  intro: 'Our training branch. Learn programming, electronics, embedded systems and networking through real projects, in a live cohort or at your own pace, and earn a certificate that anyone can verify online.',
  enrolLabel: 'Enrol now',
  portalUrl: 'https://learn.subwares.com',
  enrolUrl: 'https://learn.subwares.com/signup',
  verifyUrl: 'https://learn.subwares.com/verify',
  groupUrl: 'https://chat.whatsapp.com/Kh1lCZRGJci9tCf13KRGaN?s=cl&p=a&iam=2',
  stats: '5 | Schools\n8 | Programmes\n7 | Career pathways\n100% | Hands-on',
  aboutTitle: 'Learn the practical way',
  about: 'Subwares Learning runs on the Learning Portal at learn.subwares.com. The same engineers who build and repair technology at Subwares Solutions design the courses, so you learn what the work actually needs.\n\nYou apply for a course on the portal, the school approves you, and your approved courses appear on your dashboard with units, quizzes, labs, forums and a progress bar that fills in as you go.',
  schoolsTitle: 'Five schools, one portal',
  schools: 'School of Computing and Software Development | Programming, web, databases, software engineering, AI and data.\nSchool of Electrical and Electronics Engineering Technology | Electrical principles, circuits, power, measurement, PCB design and industrial electronics.\nSchool of Embedded Systems, Robotics and IoT | Arduino, ESP32, sensors, robotics, IoT and embedded product development.\nSchool of Networking, Cybersecurity and Cloud Technology | Networks, servers, cybersecurity, cloud and DevOps.\nShared Foundation and Professional Studies | Mathematics, physics, communication, safety, ethics and professional skills that support every school.',
  waysTitle: 'Join a cohort or learn at your own pace',
  ways: 'Cohort | A group starts together on a set date. Units open week by week, with due dates, unit discussions and an instructor guiding the class.\nSelf-paced | Learn when it suits you and work through the units in order, with the same quizzes, labs and certificate.\nBoth options? | Some courses offer only one way to learn. The course page on the portal shows what is available.',
  nextCohort: '',
  stepsTitle: 'From sign-up to certificate',
  steps: 'Create your account | Sign up on the portal and confirm your email.\nApply for a course | Choose the course and, where offered, Cohort or Self-paced.\nGet approved | The school approves your application. Paid courses open after payment is confirmed.\nLearn and earn | Finish the units, labs and quizzes and your certificate is issued automatically.',
  featuresTitle: 'Built for hands-on learning',
  features: 'Hands-on labs | Run Python, JavaScript and SQL in your browser, simulate circuits and practise networking.\nForums and an AI tutor | Ask your instructor and classmates, and get hints from the AI tutor.\nAutomatic progress | Mark units complete and watch your progress and grades update.\nVerified certificates | Every certificate has a serial number and QR code that anyone can check online.\nStudent ID | Every student gets a unique ID for records and certificates.\nSecure payment | Pay through Paystack when a course has a fee.',
  teachTitle: 'Are you an instructor or an industry expert?',
  teachIntro: 'We are building a team of practical instructors. Tell us what you can teach and your experience, and we will get back to you.',
  faq: 'Who runs Subwares Learning? | It is a branch of Subwares Solutions, run by the same team that builds and repairs technology.\nHow do I join? | Create an account on learn.subwares.com, apply for a course and wait for approval.\nHow do I know a certificate is real? | Enter its serial number, or scan its QR code, on the verify page of the portal.\nCan I join the WhatsApp group? | Yes. Use the join button on this page for updates and announcements.',
  ctaTitle: 'Start learning with Subwares',
  ctaBody: 'Create your account, apply for a course, and learn with real projects.'
};

export const PRIVACY = '*Last updated: December 2026*\n\nThis page explains what information Subwares Solutions collects on this website and how we use it. We aim to follow the Nigeria Data Protection Act 2023.\n\n## What we collect\n\n- **Messages and bookings.** Your name, email, phone number and what you tell us when you use the contact, booking, repair or instructor forms.\n- **Repairs.** The device and the problem you describe, and the tracking code we give you.\n- **Dashboard accounts.** For staff only: name, email and a password stored in scrambled form.\n\nWe do not run advertising trackers. The only cookie we set is the login cookie for the staff dashboard.\n\n## How we use it\n\nWe use your details to reply to you, to do the work you asked for, to send confirmations and repair updates, and to keep records of our work. We do not sell your information.\n\n## Who can see it\n\nOur team can see it. Our website runs on Cloudflare, and emails are sent through Resend. These providers process data for us so the service works. We may share information if the law requires it.\n\n## Subwares Learning\n\nThe Learning Portal at learn.subwares.com collects student records and uses Paystack for payments. It is run by Subwares Solutions under the same principles.\n\n## Your rights\n\nYou can ask to see, correct or delete the information we hold about you. Email us and we will respond. We keep information for as long as we need it for the purpose it was collected, or as the law requires.\n\n## Contact\n\nUse the contact page or the email address shown in the footer of this site.';
export const TERMS = '*Last updated: December 2026*\n\nThese terms apply when you use this website or ask Subwares Solutions for a service.\n\n## Quotes and bookings\n\nA booking request is not a contract. We confirm the scope, the date and the price with you before work starts, and work begins once you agree.\n\n## Repairs\n\nWe diagnose a device and tell you the cost before repairing it. Back up your data before you hand over a device. We take care of your data, but we cannot guarantee that it will not be lost during a repair. Any warranty on our work is stated when we hand the device back.\n\n## Software and projects\n\nThe scope, delivery and ownership of custom work are agreed in writing with you for each project.\n\n## Subwares Learning\n\nStudents on learn.subwares.com follow the school rules shown on the portal, including honest work and respect for others. Certificates are issued only when the course requirements are met and may be revoked if they were obtained dishonestly.\n\n## Using this website\n\nPlease do not misuse the website or try to break into it. We may change these terms, and the date at the top shows the latest version.\n\n## Contact\n\nUse the contact page for any questions about these terms.';

const jsonOf = d => JSON.stringify(d);
async function row(env, id) { return env.DB.prepare('SELECT id, draft, live, del FROM docs WHERE id=?').bind(id).first(); }
async function write(env, id, draft, live) { await env.DB.prepare('UPDATE docs SET draft=?, live=?, updated=? WHERE id=?').bind(draft, live, Date.now(), id).run(); }
async function addDoc(env, id, sort, data) {
  if (await row(env, id)) return; const now = Date.now(), j = jsonOf(data);
  await env.DB.prepare('INSERT INTO docs (id, kind, sort, draft, live, del, created, updated, by) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)').bind(id, id.split(':').slice(0, 2).join(':'), sort, j, j, now, now, 'upgrade').run();
}
// add keys a page does not have yet, in both the draft and the published copy
async function fill(env, id, defaults) {
  const r = await row(env, id); if (!r) return addDoc(env, id, 0, defaults);
  const f = raw => { let d; try { d = JSON.parse(raw); } catch (e) { return raw; } if (!d) return raw; for (const k of Object.keys(defaults)) if (d[k] === undefined) d[k] = defaults[k]; return jsonOf(d); };
  await write(env, id, r.draft ? f(r.draft) : r.draft, r.live ? f(r.live) : r.live);
}
async function change(env, id, fn) {
  const r = await row(env, id); if (!r) return;
  const f = raw => { let d; try { d = JSON.parse(raw); } catch (e) { return raw; } if (!d) return raw; return jsonOf(fn(d) || d); };
  await write(env, id, r.draft ? f(r.draft) : r.draft, r.live ? f(r.live) : r.live);
}
export async function runUpgrades(env) {
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)').run();
  const cur = await env.DB.prepare("SELECT v FROM meta WHERE k='upgrade'").first(), ver = cur ? +cur.v : 0;
  if (ver >= 2) return;
  if (ver < 1) await upgrade1(env);
  await change(env, 'cfg:nav', d => { if (!/\|\s*\/shop\s*(\n|$)/.test(String(d.items || ''))) { const l = String(d.items || '').split('\n'), i = l.findIndex(x => /\|\s*\/products\s*$/.test(x)); l.splice(i >= 0 ? i + 1 : 1, 0, 'Shop | /shop'); d.items = l.join('\n'); } });
  await change(env, 'cfg:site', d => { if (!d.rc) d.rc = 'RC 10094970'; });
  await fill(env, 'page:home', { shopTitle: 'Computers, laptops and devices', shopText: 'Shop new, refurbished and used laptops, desktops, printers, monitors and accessories. Pay securely with Paystack or on delivery, and get a stamped digital receipt. Have a device to sell? Create a seller account and list it for free.' });
  await env.DB.prepare("INSERT INTO meta (k, v) VALUES ('upgrade', '2') ON CONFLICT(k) DO UPDATE SET v='2'").run();
}
async function upgrade1(env) {
  await change(env, 'page:learn', d => { if (d.title === 'Learn') d.title = LEARN.title; if (d.intro === 'Practical courses and tutorials from people who build and fix this technology every day.') d.intro = LEARN.intro; });
  await fill(env, 'page:learn', LEARN);
  await fill(env, 'page:book', { title: 'Book a service', intro: 'Tell us what you need and when. We will confirm the details and the price with you before any work starts.', seoTitle: '', seoDesc: '' });
  await change(env, 'cfg:theme', d => { const same = ['navy', 'teal', 'amber'].every(k => String(d[k] || '').toLowerCase() === OLD_THEME[k]); if (same) Object.assign(d, NEW_THEME); });
  await change(env, 'cfg:nav', d => { if (String(d.items || '').replace(/\r/g, '').trim() === OLD_NAV) d.items = NEW_NAV; });
  await change(env, 'cfg:site', d => { if (!d.logo) d.logo = '/brand/logo.jpg'; });
  await addDoc(env, 'item:product:learn', 2, { name: 'Subwares Learning Portal', tagline: 'Our training branch. Apply for practical courses, learn in a cohort or at your own pace, and earn certificates anyone can verify.', status: 'live', url: 'https://learn.subwares.com', priceNote: 'Free and paid courses', image: '', details: 'Programming, electronics, embedded systems and networking, with labs, quizzes, forums and an AI tutor. See [all the details](/learn).', featured: true });
  await addDoc(env, 'page:custom:privacy', 90, { title: 'Privacy policy', slug: 'privacy', body: PRIVACY, hidden: false, seoTitle: '', seoDesc: '' });
  await addDoc(env, 'page:custom:terms', 91, { title: 'Terms of service', slug: 'terms', body: TERMS, hidden: false, seoTitle: '', seoDesc: '' });
  const tm = await env.DB.prepare("SELECT COUNT(*) c FROM docs WHERE kind='item:team' AND del=0").first();
  if (!tm || !tm.c) await addDoc(env, 'item:team:ceo', 1, { name: 'Usman Sultan Bukar', role: 'Chief Executive Officer', bio: 'Leads Subwares Solutions and its learning branch.', photo: '' });
}
