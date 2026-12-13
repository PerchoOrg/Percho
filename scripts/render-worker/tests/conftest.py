"""Placeholders for what worker.py reads at import, so the tests collect on a
machine with no .env.local (CI). A real value already in the environment, or
in .env.local, wins. No test here makes a network call."""

import os

for _key in (
    "NEXT_PUBLIC_SUPABASE_URL",
    "SUPABASE_SERVICE_ROLE_KEY",
    "CLOUDFLARE_ACCOUNT_ID",
    "CLOUDFLARE_STREAM_API_TOKEN",
):
    os.environ.setdefault(_key, "http://localhost" if _key.endswith("URL") else "test")
