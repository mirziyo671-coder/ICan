from io import BytesIO
from typing import Any

import qrcode
from PIL import Image, ImageDraw, ImageFont


def _load_font(size: int, bold: bool = False) -> ImageFont.ImageFont:
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
        if bold
        else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "arial.ttf",
    ]
    for path in candidates:
        try:
            return ImageFont.truetype(path, size)
        except OSError:
            continue
    return ImageFont.load_default()


def build_id_card_png(card: dict[str, Any], public_web_url: str) -> bytes:
    """Render a crisp digital ICAN GLOBAL ID card PNG with a real scannable QR code."""
    w, h = 960, 540
    navy = (15, 39, 68)
    forest = (21, 94, 71)
    gold = (194, 152, 56)
    ink = (20, 29, 43)
    muted = (92, 105, 122)

    img = Image.new("RGB", (w, h), (255, 255, 255))
    draw = ImageDraw.Draw(img)

    # Header bar
    draw.rectangle([0, 0, w, 108], fill=navy)
    draw.rectangle([0, 108, w, 114], fill=gold)

    draw.text((40, 26), "ICAN GLOBAL", fill=(255, 255, 255), font=_load_font(30, bold=True))
    draw.text(
        (40, 68),
        "International Coalition for Advancement of Nature and Humanity",
        fill=(220, 228, 238),
        font=_load_font(16),
    )

    ican_id = str(card.get("icanId", ""))
    status = str(card.get("cardStatus", "active")).upper()
    draw.text((w - 170, 42), status, fill=gold, font=_load_font(20, bold=True))

    # Member details
    draw.text((40, 150), "F.I.Sh. / Name", fill=muted, font=_load_font(16))
    draw.text((40, 178), str(card.get("displayName", "—")), fill=ink, font=_load_font(32, bold=True))

    draw.text((40, 236), "ICAN ID", fill=muted, font=_load_font(16))
    draw.text((40, 262), ican_id, fill=navy, font=_load_font(28, bold=True))

    draw.text((40, 318), "Maqom / Status", fill=muted, font=_load_font(16))
    draw.text((40, 344), str(card.get("statusTier", "official_member")), fill=forest, font=_load_font(22, bold=True))

    draw.text((340, 318), "Hudud / Region", fill=muted, font=_load_font(16))
    draw.text((340, 344), str(card.get("region", "—")), fill=ink, font=_load_font(22))

    draw.text((40, 404), "Berilgan / Issued", fill=muted, font=_load_font(15))
    draw.text((40, 428), str(card.get("issuedAt", "—")), fill=ink, font=_load_font(18))

    draw.text((240, 404), "Amal qiladi / Valid until", fill=muted, font=_load_font(15))
    draw.text((240, 428), str(card.get("expiresAt", "—")), fill=ink, font=_load_font(18))

    # QR code
    verify_url = f"{public_web_url}/?verify={ican_id}"
    qr = qrcode.QRCode(box_size=8, border=2)
    qr.add_data(verify_url)
    qr.make(fit=True)
    qr_img = qr.make_image(fill_color="#0F2744", back_color="white").convert("RGB").resize((240, 240))
    draw.rectangle([w - 294, 154, w - 34, 414], outline=(218, 224, 232), width=2)
    img.paste(qr_img, (w - 284, 164))

    # Disclaimer footer
    draw.rectangle([0, h - 56, w, h], fill=(244, 246, 248))
    draw.text(
        (40, h - 38),
        "ICAN ichki identifikatsiya vositasi — davlat hujjati o‘rnini bosmaydi.",
        fill=muted,
        font=_load_font(15),
    )

    out = BytesIO()
    img.save(out, format="PNG")
    return out.getvalue()
