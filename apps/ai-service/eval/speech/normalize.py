"""M-WER normalization (feasibility §6.3, owner-approved 2026-12-18).

Removes punctuation, diacritics and tatweel; maps alef hamza/madda forms to bare alef; maps
Eastern Arabic digits to Western; drops SYRA annotation tags such as ``<pause>``. Keeps ة/ه and
ى/ي distinct and keeps dialect spellings, because those can change meaning.
"""

from __future__ import annotations

import re
import unicodedata

_TAG = re.compile(r"<[^<>\s]{1,20}>")
_DIACRITICS = re.compile("[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed]")
_TATWEEL = "\u0640"
_ALEF_FORMS = str.maketrans({"أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا"})
_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")


def normalize_text(text: str) -> str:
    text = _TAG.sub(" ", text)
    text = _DIACRITICS.sub("", text).replace(_TATWEEL, "")
    text = text.translate(_ALEF_FORMS).translate(_DIGITS)
    text = "".join(" " if unicodedata.category(ch)[0] in {"P", "S"} else ch for ch in text)
    return " ".join(text.split())
