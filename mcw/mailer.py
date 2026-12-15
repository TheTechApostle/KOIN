"""KOIN branded email delivery. Configure SMTP_* environment variables; safe no-op when unset."""
import os, smtplib, logging
from email.message import EmailMessage
from email.utils import formataddr
from html import escape

log = logging.getLogger(__name__)

def configured():
    return bool(os.environ.get("SMTP_HOST") and os.environ.get("SMTP_USERNAME") and
                os.environ.get("SMTP_PASSWORD") and os.environ.get("MAIL_FROM"))

def send_koin_email(to, subject, heading, intro, body_html, cta_label=None, cta_url=None, footer=None):
    if not to or not configured():
        log.info("KOIN email skipped (recipient or SMTP configuration missing): %s", to)
        return False
    brand = os.environ.get("KOIN_BRAND_NAME", "KOIN")
    accent = "#5b35b5"
    cta = (f'<p style="margin:28px 0"><a href="{escape(cta_url, quote=True)}" '
           f'style="background:{accent};color:#fff;padding:14px 24px;border-radius:10px;'
           f'text-decoration:none;font-weight:700;display:inline-block">{escape(cta_label)}</a></p>'
           if cta_label and cta_url else "")
    html = f"""<!doctype html><html><body style="margin:0;background:#f4f1fb;font-family:Arial,sans-serif;color:#24213a">
    <div style="max-width:620px;margin:32px auto;background:#fff;border-radius:18px;overflow:hidden">
    <div style="background:linear-gradient(120deg,#24115c,#6336c5);padding:26px 32px;color:#fff">
    <div style="font-size:24px;font-weight:800;letter-spacing:4px">✚ {escape(brand)}</div>
    <div style="font-size:12px;opacity:.85;margin-top:5px">Fellowship. Faith. Community.</div></div>
    <div style="padding:32px"><h1 style="font-size:24px;margin:0 0 14px">{escape(heading)}</h1>
    <p style="line-height:1.7;color:#514d65">{intro}</p>{body_html}{cta}
    <p style="line-height:1.7;color:#514d65">“And let us consider one another to provoke unto love and to good works.” — Hebrews 10:24</p>
    </div><div style="background:#f8f6fc;padding:18px 32px;color:#77718a;font-size:12px;line-height:1.6">
    {escape(footer or "You are receiving this because you have an account or connection on KOIN.")}<br>
    <a href="{escape(os.environ.get('KOIN_APP_URL','https://example.com'), quote=True)}" style="color:#5b35b5">Open KOIN</a>
    </div></div></body></html>"""
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = formataddr((brand, os.environ["MAIL_FROM"]))
    msg["To"] = to
    msg.set_content(f"{heading}\n\n{intro}\n\nOpen KOIN: {os.environ.get('KOIN_APP_URL','')}")
    msg.add_alternative(html, subtype="html")
    host = os.environ["SMTP_HOST"]
    port = int(os.environ.get("SMTP_PORT", "587"))
    timeout = int(os.environ.get("SMTP_TIMEOUT", "15"))
    try:
        if os.environ.get("SMTP_USE_SSL", "false").lower() == "true":
            with smtplib.SMTP_SSL(host, port, timeout=timeout) as server:
                server.login(os.environ["SMTP_USERNAME"], os.environ["SMTP_PASSWORD"])
                server.send_message(msg)
        else:
            with smtplib.SMTP(host, port, timeout=timeout) as server:
                if os.environ.get("SMTP_USE_TLS", "true").lower() == "true":
                    server.starttls()
                server.login(os.environ["SMTP_USERNAME"], os.environ["SMTP_PASSWORD"])
                server.send_message(msg)
        return True
    except Exception:
        log.exception("Could not send KOIN email to %s", to)
        return False

def welcome(name, email, app_url):
    return send_koin_email(email, "Welcome to KOIN — let's walk together", 
        f"Welcome to KOIN, {name}!", 
        "Your KOIN journey starts here. KOIN is a fellowship community built to help believers connect, encourage one another and grow together.",
        """<div style="background:#f8f6fc;border-radius:12px;padding:18px;margin:20px 0">
        <b>Here are a few ways to get started:</b><ul style="line-height:1.9;padding-left:20px">
        <li><b>Find fellowship:</b> connect with believers and build meaningful friendships.</li>
        <li><b>Pray together:</b> share prayer requests and stand with others.</li>
        <li><b>Grow in the Word:</b> read and listen to Scripture.</li>
        <li><b>Find a church:</b> discover churches and service information.</li>
        <li><b>Meet together:</b> join KOIN video fellowships and prayer meetings.</li></ul></div>""",
        "Explore KOIN", app_url, "Welcome to the KOIN family.")
