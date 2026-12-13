// What can be edited in the dashboard. The dashboard and the server both read this, so they always agree.
// Field types: text, area, md (simple formatting), lines (one per line), select, bool, number, media (picked from the library), color.
const T = (k, label, extra = {}) => ({ k, label, t: 'text', ...extra });
const A = (k, label, extra = {}) => ({ k, label, t: 'area', ...extra });
const M = (k, label, extra = {}) => ({ k, label, t: 'md', ...extra });
const L = (k, label, extra = {}) => ({ k, label, t: 'lines', ...extra });
const B = (k, label, extra = {}) => ({ k, label, t: 'bool', ...extra });
const S = (k, label, opts, extra = {}) => ({ k, label, t: 'select', opts, ...extra });
const I = (k, label, extra = {}) => ({ k, label, t: 'media', ...extra });
const SEO = [T('seoTitle', 'Search title (optional)', { help: 'What Google shows as the page title.' }), A('seoDesc', 'Search description (optional)', { rows: 2, help: 'One or two sentences, up to 160 characters.' })];

export const SCHEMAS = {
  'cfg:site': { label: 'Website settings', fields: [T('name', 'Site name'), T('tagline', 'Tagline'), A('description', 'Default search description', { rows: 2 }), I('logo', 'Logo (optional)'), T('email', 'Public email'), T('phone', 'Phone'), T('whatsapp', 'WhatsApp number', { help: 'Digits with country code, for example 2348012345678. Shows a floating chat button.' }), T('address', 'Address or service area'), T('hours', 'Opening hours'), T('notifyEmail', 'Send new enquiries to this email'), L('social', 'Social links', { help: 'One per line: Name | https://link' }), A('footerText', 'Footer note', { rows: 2 })] },
  'cfg:theme': { label: 'Look and feel', fields: [{ k: 'navy', label: 'Dark colour', t: 'color' }, { k: 'teal', label: 'Main colour', t: 'color' }, { k: 'amber', label: 'Button colour', t: 'color' }, S('font', 'Fonts', [['tech', 'Technical (Space Grotesk and Inter)'], ['clean', 'Clean (Inter)'], ['serif', 'Editorial (Fraunces and Inter)']]), { k: 'customCss', label: 'Custom CSS (owner only, advanced)', t: 'area', rows: 6, ownerOnly: true, help: 'Only for small visual fixes. A mistake here can break the look of the site; clear the box to undo.' }] },
  'cfg:nav': { label: 'Menu', fields: [L('items', 'Menu links', { rows: 10, help: 'One per line: Label | /address | button (write button on the last one to make it a button). Use /services, /products, /about or any full web address.' })] },
  'page:home': { label: 'Home page', fields: [T('badge', 'Small line above the headline'), T('headline', 'Headline'), A('sub', 'Sub-headline', { rows: 3 }), T('cta1Label', 'Main button label'), T('cta1Url', 'Main button link'), T('cta2Label', 'Second button label'), T('cta2Url', 'Second button link'), L('trust', 'Trust bar (one short point per line)'), T('problemTitle', 'Problem and solution heading'), M('problemBody', 'Problem and solution text'), T('offeringsTitle', 'Services heading'), T('productsTitle', 'Featured products and projects heading'), T('stepsTitle', 'How it works heading'), L('steps', 'How it works steps', { help: 'One per line: Step title | one sentence' }), T('teamTitle', 'Team heading'), A('teamIntro', 'Team intro', { rows: 2 }), T('testimonialsTitle', 'Testimonials heading'), T('ctaTitle', 'Final call to action heading'), A('ctaBody', 'Final call to action text', { rows: 2 }), ...SEO] },
  'page:services': { label: 'Services page', fields: [T('title', 'Heading'), A('intro', 'Introduction', { rows: 3 }), M('process', 'How we work (optional)'), ...SEO] },
  'page:products': { label: 'Products page', fields: [T('title', 'Heading'), A('intro', 'Introduction', { rows: 3 }), ...SEO] },
  'page:projects': { label: 'Projects page', fields: [T('title', 'Heading'), A('intro', 'Introduction', { rows: 3 }), ...SEO] },
  'page:learn': { label: 'Learn page', fields: [T('title', 'Heading'), A('intro', 'Introduction', { rows: 3 }), M('body', 'Free resources and notes (optional)'), ...SEO] },
  'page:about': { label: 'About page', fields: [T('title', 'Heading'), A('intro', 'Introduction', { rows: 3 }), M('body', 'Our story'), L('values', 'Values (one per line: Title | sentence)'), ...SEO] },
  'page:contact': { label: 'Contact page', fields: [T('title', 'Heading'), A('intro', 'Introduction', { rows: 3 }), ...SEO] },
  'page:repairs': { label: 'Repairs page', fields: [T('title', 'Heading'), A('intro', 'Introduction', { rows: 3 }), M('body', 'What we repair and how it works'), ...SEO] },
  'item:service': { label: 'Service', plural: 'Services', title: 'title', fields: [T('title', 'Name'), S('icon', 'Icon', [['code', 'Code'], ['chip', 'Electronics'], ['wrench', 'Repairs'], ['people', 'Freelance and consulting'], ['book', 'Learning'], ['net', 'Networks']]), A('blurb', 'Short description', { rows: 2 }), M('details', 'Full details (optional)'), T('priceFrom', 'Starting price (optional)', { help: 'For example: From NGN 50,000' }), B('featured', 'Show on the home page')] },
  'item:product': { label: 'Product', plural: 'Products', title: 'name', fields: [T('name', 'Name'), T('tagline', 'One-line description'), S('status', 'Status', [['live', 'Live'], ['beta', 'Beta'], ['soon', 'Coming soon']]), T('url', 'Web address of the product'), T('priceNote', 'Price note (optional)'), I('image', 'Picture (optional)'), M('details', 'More details (optional)'), B('featured', 'Show on the home page')] },
  'item:project': { label: 'Project', plural: 'Projects', title: 'title', fields: [T('title', 'Title'), S('category', 'Type', [['software', 'Software'], ['hardware', 'Hardware'], ['mixed', 'Software and hardware']]), T('client', 'Client (optional)'), A('problem', 'The problem', { rows: 3 }), A('solution', 'What we did', { rows: 3 }), T('tech', 'Tools and parts used'), A('result', 'The result', { rows: 2 }), I('image', 'Picture (optional)'), B('featured', 'Show on the home page')] },
  'item:course': { label: 'Course', plural: 'Learn', title: 'title', fields: [T('title', 'Title'), S('level', 'Level', [['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced']]), T('format', 'Format', { help: 'For example: Online, weekends, 6 weeks' }), A('blurb', 'Description', { rows: 3 }), S('status', 'Status', [['open', 'Open for enrolment'], ['soon', 'Coming soon']]), T('url', 'Enrol or details link (optional)'), T('priceNote', 'Price note (optional)')] },
  'item:team': { label: 'Team member', plural: 'Team', title: 'name', fields: [T('name', 'Name'), T('role', 'Role'), A('bio', 'Short bio', { rows: 3 }), I('photo', 'Photo (optional)')] },
  'item:testimonial': { label: 'Testimonial', plural: 'Testimonials', title: 'author', fields: [A('quote', 'What they said', { rows: 3 }), T('author', 'Name'), T('role', 'Role or company (optional)')] },
  'item:faq': { label: 'Question', plural: 'FAQs', title: 'q', fields: [T('q', 'Question'), A('a', 'Answer', { rows: 3 })] },
  'page:custom': { label: 'Page', plural: 'Pages', title: 'title', fields: [T('title', 'Page title'), T('slug', 'Web address ending', { help: 'Letters, numbers and dashes. The page will be at yoursite.com/p/this-ending' }), M('body', 'Content'), B('hidden', 'Hide this page'), ...SEO] }
};
export const schemaOf = id => SCHEMAS[id.startsWith('item:') || id.startsWith('page:custom') ? id.split(':').slice(0, 2).join(':') : id] || (id.startsWith('page:custom:') ? SCHEMAS['page:custom'] : null);
export const kindOf = id => id.startsWith('page:custom:') ? 'page:custom' : id.startsWith('item:') ? id.split(':').slice(0, 2).join(':') : id;
export function clean(id, data) {
  const sc = SCHEMAS[kindOf(id)]; if (!sc) return null; const out = {};
  for (const f of sc.fields) {
    const v = data ? data[f.k] : undefined;
    if (f.t === 'bool') out[f.k] = !!v;
    else if (f.t === 'number') out[f.k] = Math.max(0, Math.min(1e9, +v || 0));
    else if (f.t === 'color') out[f.k] = /^#[0-9a-fA-F]{6}$/.test(v || '') ? v : '';
    else if (f.t === 'select') out[f.k] = f.opts.some(o => o[0] === v) ? v : f.opts[0][0];
    else if (f.t === 'md' || f.t === 'area' || f.t === 'lines') out[f.k] = String(v == null ? '' : v).replace(/\r/g, '').slice(0, f.t === 'md' ? 20000 : 4000);
    else out[f.k] = String(v == null ? '' : v).replace(/\r/g, '').replace(/\n/g, ' ').slice(0, 300);
  }
  if (id.startsWith('page:custom:')) out.slug = out.slug.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || id.split(':')[2].toLowerCase().replace(/[^a-z0-9]/g, '');
  return out;
}
