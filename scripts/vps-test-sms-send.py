#!/usr/bin/env python3
"""One-off: test SMS send via api.sms-gate.app public cloud."""
import base64
import json
import sys
import urllib.error
import urllib.request

USER = "HXCATV"
PASS = "mvgf6hyw9vtvpd"
DEVICE = "amdRrzmvnfZlVJzHMr3ff"
PHONE = "+254725757767"
URL = "https://api.sms-gate.app/3rdparty/v1/messages"

payload = {
    "textMessage": {"text": "IMIS SMS test from VPS — Communication Center is live."},
    "phoneNumbers": [PHONE],
    "deviceId": DEVICE,
    "simNumber": 2,
}

auth = base64.b64encode(f"{USER}:{PASS}".encode()).decode()
req = urllib.request.Request(
    URL,
    data=json.dumps(payload).encode(),
    headers={
        "Content-Type": "application/json",
        "Authorization": f"Basic {auth}",
    },
    method="POST",
)

try:
    with urllib.request.urlopen(req, timeout=20) as resp:
        body = resp.read().decode()
        print(f"HTTP {resp.status}")
        print(body)
except urllib.error.HTTPError as e:
    print(f"HTTP {e.code}")
    print(e.read().decode())
    sys.exit(1)
