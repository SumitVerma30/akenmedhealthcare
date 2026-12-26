from pathlib import Path
import re, shutil
root=Path('/mnt/data/akenmed-nav-work')
pub=root/'public'

menu='''<div class="nav-enquiry">
          <button class="button button-primary enquiry-toggle" type="button" aria-expanded="false" aria-controls="enquiry-menu">Make an enquiry <span aria-hidden="true">↗</span></button>
          <div class="enquiry-menu" id="enquiry-menu" hidden>
            <a class="enquiry-menu-primary" href="/#contact">Send an enquiry <span>↗</span></a>
            <a href="/account">Customer login</a>
            <a href="/staff">Staff login</a>
          </div>
        </div>'''

# Update pages which already have the slim utility bar and complete header.
for name in ['index.html','products.html','product.html']:
    p=pub/name
    s=p.read_text()
    # Replace both previous utility links with a single admin entry.
    s=re.sub(r'<div><a href="/staff">Staff access</a><span class="top-sep">/</span><a href="/account">Customer account</a></div>',
             '<div><a class="admin-login-link" href="/admin">Admin login <span aria-hidden="true">↗</span></a></div>',s)
    # Replace main nav and any separate action CTA with navigation dropdown.
    pattern=r'<nav class="main-nav"[^>]*>.*?</nav>(?:\s*<a class="button button-primary header-action"[^>]*>.*?</a>)?'
    m=re.search(pattern,s,re.S)
    if not m:
        raise RuntimeError(f'Header navigation not found in {name}')
    if name=='index.html':
        links='<a href="#company">Company</a><a href="/products">Products</a><a href="#quality">Quality approach</a><a href="#partners">Partnerships</a><a href="#contact">Contact</a>'
    else:
        links='<a href="/#company">Company</a><a class="active" href="/products">Products</a><a href="/#quality">Quality approach</a><a href="/#partners">Partnerships</a><a href="/#contact">Contact</a>'
    nav=f'<nav class="main-nav" aria-label="Main navigation">{links}{menu}</nav>'
    s=s[:m.start()]+nav+s[m.end():]
    # Remove login shortcuts from footer: these are now grouped in the navigation menu.
    s=s.replace('<a href="/account">Customer account</a><a href="/staff">Staff access</a>','')
    p.write_text(s)

# Give legal/info pages the same public header treatment and access placement.
for name in ['privacy.html','terms.html','disclaimer.html']:
    p=pub/name
    s=p.read_text()
    top='<div class="topline"><div class="container topline-inner"><span><i class="live-dot"></i> Akenmed Healthcare / Information</span><div><a class="admin-login-link" href="/admin">Admin login <span aria-hidden="true">↗</span></a></div></div></div>'
    # Insert the top line before the header if not already present.
    s=s.replace('<body class="inner-page"><header class="site-header">','<body class="inner-page">'+top+'<header class="site-header">')
    # Replace existing legal-page nav with the shared navigation and enquiry menu.
    pattern=r'<nav class="main-nav"[^>]*>.*?</nav>'
    m=re.search(pattern,s,re.S)
    if not m:
        raise RuntimeError(f'Legal navigation not found in {name}')
    links='<a href="/">Company</a><a href="/products">Products</a><a href="/#quality">Quality approach</a><a href="/#partners">Partnerships</a><a href="/#contact">Contact</a>'
    nav=f'<button class="nav-toggle" type="button" aria-expanded="false" aria-label="Open menu"><span></span><span></span></button><nav class="main-nav" aria-label="Main navigation">{links}{menu}</nav>'
    s=s[:m.start()]+nav+s[m.end():]
    p.write_text(s)

# Mirror public assets into the original Node backend's static tree.
backend_pub=root/'backend'/'public'
if backend_pub.exists():
    for p in pub.rglob('*'):
        if p.is_file():
            rel=p.relative_to(pub)
            dest=backend_pub/rel
            dest.parent.mkdir(parents=True,exist_ok=True)
            shutil.copy2(p,dest)

# Add accessible dropdown behavior and keep the existing mobile menu logic.
sitejs=pub/'assets'/'site.js'
s=sitejs.read_text()
old="""const navToggle=document.querySelector('.nav-toggle');
const mainNav=document.querySelector('.main-nav');
if(navToggle&&mainNav){navToggle.addEventListener('click',()=>{const open=navToggle.getAttribute('aria-expanded')==='true';navToggle.setAttribute('aria-expanded',String(!open));mainNav.classList.toggle('open',!open);});mainNav.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{mainNav.classList.remove('open');navToggle.setAttribute('aria-expanded','false');}));}
"""
new="""const navToggle=document.querySelector('.nav-toggle');
const mainNav=document.querySelector('.main-nav');
if(navToggle&&mainNav){navToggle.addEventListener('click',()=>{const open=navToggle.getAttribute('aria-expanded')==='true';navToggle.setAttribute('aria-expanded',String(!open));mainNav.classList.toggle('open',!open);});}
const enquiryWrap=document.querySelector('.nav-enquiry');
const enquiryToggle=document.querySelector('.enquiry-toggle');
const enquiryMenu=document.querySelector('.enquiry-menu');
function closeEnquiryMenu(){if(!enquiryToggle||!enquiryMenu)return;enquiryMenu.hidden=true;enquiryToggle.setAttribute('aria-expanded','false');}
if(enquiryWrap&&enquiryToggle&&enquiryMenu){
  enquiryToggle.addEventListener('click',()=>{const opening=enquiryMenu.hidden;enquiryMenu.hidden=!opening;enquiryToggle.setAttribute('aria-expanded',String(opening));});
  enquiryMenu.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{closeEnquiryMenu();if(mainNav&&navToggle){mainNav.classList.remove('open');navToggle.setAttribute('aria-expanded','false');}}));
  document.addEventListener('pointerdown',event=>{if(!enquiryWrap.contains(event.target))closeEnquiryMenu();});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!enquiryMenu.hidden){closeEnquiryMenu();enquiryToggle.focus();}});
}
if(mainNav){mainNav.querySelectorAll('a:not(.enquiry-menu a)').forEach(a=>a.addEventListener('click',()=>{closeEnquiryMenu();if(navToggle){mainNav.classList.remove('open');navToggle.setAttribute('aria-expanded','false');}}));}
"""
if old not in s:
    raise RuntimeError('Existing site.js nav block not found')
s=s.replace(old,new)
sitejs.write_text(s)
if backend_pub.exists():
    shutil.copy2(sitejs,backend_pub/'assets'/'site.js')

# Append focused styling for the utility admin link and the enquiry dropdown.
css=pub/'assets'/'site.css'
s=css.read_text()
s += '''\n\n/* Navigation access menu: customer/staff sign-in lives under Make an enquiry. */
.topline .admin-login-link{display:inline-flex;align-items:center;gap:7px;color:#fff;opacity:.94;font-weight:700;letter-spacing:.02em}
.topline .admin-login-link span{color:#85c2b1;font-size:12px}
.nav-enquiry{position:relative;display:flex;align-items:center;flex:0 0 auto}
.enquiry-toggle{display:inline-flex;align-items:center;justify-content:center;gap:12px;min-height:42px;padding:0 17px;border:0;border-radius:2px;font:600 11px var(--sans);cursor:pointer;white-space:nowrap}
.enquiry-toggle span{font-size:14px;line-height:1}
.enquiry-menu{display:none;position:absolute;top:calc(100% + 11px);right:0;z-index:60;min-width:218px;padding:8px;background:#fff;border:1px solid #e4ebe6;box-shadow:0 18px 42px rgba(10,30,50,.16)}
.enquiry-menu:not([hidden]){display:grid}
.enquiry-menu a{display:flex;align-items:center;justify-content:space-between;padding:12px 13px;color:#35495b;font-size:11px;font-weight:600;text-decoration:none;border-bottom:1px solid #eef2ef}
.enquiry-menu a:last-child{border-bottom:0}
.enquiry-menu a:hover,.enquiry-menu a:focus-visible{background:#f1f6f2;color:#167f76;outline:none}
.enquiry-menu .enquiry-menu-primary{color:#147d74;font-weight:700}
@media(max-width:760px){
  .topline{height:34px}
  .topline-inner>span{max-width:68%}
  .topline-inner>div{gap:0}
  .nav-enquiry{width:100%;display:block;padding-top:12px}
  .enquiry-toggle{width:100%;justify-content:space-between;min-height:44px}
  .enquiry-menu{position:static;min-width:0;width:100%;margin-top:8px;box-shadow:none;border:1px solid #e4ebe6}
  .main-nav .enquiry-menu a{width:100%;padding:12px 13px;border-bottom:1px solid #eef2ef}
}
'''
css.write_text(s)
if backend_pub.exists():
    shutil.copy2(css,backend_pub/'assets'/'site.css')

print('Updated navigation on:', ', '.join(['index.html','products.html','product.html','privacy.html','terms.html','disclaimer.html']))
