import os
import re

ROOT = r"c:\Users\Manish\OneDrive\Desktop\Lexvanta"
LANDING_DIR = os.path.join(ROOT, "landing")
WEB_APP_DIR = os.path.join(ROOT, "apps", "web", "src", "app")

def extract_body(html_path):
    with open(html_path, 'r', encoding='utf-8') as f:
        html = f.read()
    body_match = re.search(r'<body[^>]*>(.*?)</body>', html, re.DOTALL | re.IGNORECASE)
    if body_match:
        content = body_match.group(1)
    else:
        content = html
    # Strip script tags that try to load external JS
    content = re.sub(r'<script.*?>.*?</script>', '', content, flags=re.DOTALL | re.IGNORECASE)
    return content

def safe_html_to_jsx(content, page_name, css_files):
    # Instead of brittle regex transformation for complex SVGs, 
    # we export a Next.js Server Component that renders the raw HTML.
    # This guarantees 100% pixel perfection for massive legacy static pages.
    css_imports = "\n".join([f'import "./{os.path.basename(c)}";' for c in css_files])
    
    # Escape backticks and standard interpolation symbols for React literal
    escaped_content = content.replace('`', '\\`').replace('$', '\\$')
    
    react_code = f"""
{css_imports}

export default function {page_name}() {{
  return (
    <div 
      className="legacy-html-wrapper" 
      dangerouslySetInnerHTML={{{{ __html: `{escaped_content}` }}}} 
    />
  );
}}
"""
    return react_code

def run_migration():
    print("Migrating Marketing Homepage...")
    os.makedirs(os.path.join(WEB_APP_DIR, "(marketing)"), exist_ok=True)
    
    # Copy CSS
    with open(os.path.join(LANDING_DIR, "index.css"), 'r', encoding='utf-8') as f:
        open(os.path.join(WEB_APP_DIR, "(marketing)", "landing.css"), 'w', encoding='utf-8').write(f.read())
        
    index_content = extract_body(os.path.join(LANDING_DIR, "index.html"))
    tsx = safe_html_to_jsx(index_content, "MarketingHomepage", ["landing.css"])
    open(os.path.join(WEB_APP_DIR, "(marketing)", "page.tsx"), 'w', encoding='utf-8').write(tsx)

    print("Migrating Auth Pages...")
    os.makedirs(os.path.join(WEB_APP_DIR, "(auth)", "signin"), exist_ok=True)
    os.makedirs(os.path.join(WEB_APP_DIR, "(auth)", "signup"), exist_ok=True)
    
    # Copy CSS
    with open(os.path.join(LANDING_DIR, "auth.css"), 'r', encoding='utf-8') as f:
        open(os.path.join(WEB_APP_DIR, "(auth)", "auth.css"), 'w', encoding='utf-8').write(f.read())
        
    signin_content = extract_body(os.path.join(LANDING_DIR, "signin.html"))
    signin_tsx = safe_html_to_jsx(signin_content, "SignInPage", ["../auth.css"])
    open(os.path.join(WEB_APP_DIR, "(auth)", "signin", "page.tsx"), 'w', encoding='utf-8').write(signin_tsx)
    
    signup_content = extract_body(os.path.join(LANDING_DIR, "signup.html"))
    signup_tsx = safe_html_to_jsx(signup_content, "SignUpPage", ["../auth.css"])
    open(os.path.join(WEB_APP_DIR, "(auth)", "signup", "page.tsx"), 'w', encoding='utf-8').write(signup_tsx)
    
    print("Migration complete!")

run_migration()
