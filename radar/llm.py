"""Gemma 4 31B on Amazon Bedrock (Frankfurt).

The OpenAI-compatible bedrock-mantle endpoint, with a Bedrock API key as Bearer
token. The key is read from the macOS Keychain (or AWS_BEARER_TOKEN_BEDROCK);
it is never written to a file here. This is the only module that talks to the
network, and it only ever sends what `analyze` hands it.
"""

import json
import os
import ssl
import subprocess
import time
import urllib.error
import urllib.request

KEYCHAIN_SERVICE = "whatsapp-radar-bedrock"
MODEL = os.environ.get("BEDROCK_MODEL_ID", "google.gemma-4-31b")
REGION = os.environ.get("BEDROCK_REGION", "eu-central-1")
ATTEMPTS = 3


class LLMError(RuntimeError):
    pass


def api_key() -> str:
    key = os.environ.get("AWS_BEARER_TOKEN_BEDROCK")
    if key:
        return key
    found = subprocess.run(
        ["security", "find-generic-password", "-s", KEYCHAIN_SERVICE, "-w"],
        capture_output=True, text=True,
    )
    if found.returncode != 0 or not found.stdout.strip():
        raise LLMError(
            "Bedrock anahtarı bulunamadı. Anahtar Zinciri'nde "
            f"'{KEYCHAIN_SERVICE}' kaydı ya da AWS_BEARER_TOKEN_BEDROCK gerekli."
        )
    return found.stdout.strip()


def _context() -> ssl.SSLContext:
    # python.org builds ship without a CA bundle; macOS keeps one here.
    bundle = "/etc/ssl/cert.pem"
    return ssl.create_default_context(cafile=bundle if os.path.exists(bundle) else None)


def chat(prompt: str, key: str, max_tokens: int = 500) -> str:
    """One user message in, the model's text out. Retries dropped connections, 429 and 5xx."""
    body = json.dumps({
        "model": MODEL,
        "messages": [{"role": "user", "content": prompt}],
        "max_tokens": max_tokens,
        "temperature": 0.2,
    }).encode()
    url = f"https://bedrock-mantle.{REGION}.api.aws/openai/v1/chat/completions"
    for attempt in range(1, ATTEMPTS + 1):
        request = urllib.request.Request(
            url, data=body,
            headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(request, timeout=60, context=_context()) as response:
                text = json.load(response)["choices"][0]["message"]["content"]
            if not text:
                raise LLMError("Model boş yanıt verdi")
            return text
        except urllib.error.HTTPError as err:
            if err.code not in (429, 500, 502, 503, 504) or attempt == ATTEMPTS:
                raise LLMError(f"Bedrock hatası {err.code}: {err.read()[:200]!r}") from err
        except (urllib.error.URLError, TimeoutError, KeyError, ValueError) as err:
            if attempt == ATTEMPTS:
                raise LLMError(f"Bedrock'a ulaşılamadı: {err}") from err
        time.sleep(1.5 * attempt)
    raise LLMError("Bedrock'a ulaşılamadı")


def parse_json(text: str) -> dict:
    """The JSON object inside a model answer (it may add fences or a thinking block)."""
    start, end = text.find("{"), text.rfind("}")
    if start < 0 or end <= start:
        raise LLMError("Model JSON döndürmedi")
    try:
        value = json.loads(text[start:end + 1])
    except ValueError as err:
        raise LLMError("Model geçersiz JSON döndürdü") from err
    if not isinstance(value, dict):
        raise LLMError("Model JSON nesnesi döndürmedi")
    return value
